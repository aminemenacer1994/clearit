<?php

declare(strict_types=1);

namespace App\Domain\Verify;

use Illuminate\Support\Facades\Http;
use Throwable;

final class HttpSourceRetrieval implements SourceRetrievalAdapter
{
    /** @var list<string> */
    private const STOP = ['the', 'and', 'for', 'are', 'was', 'with', 'from', 'that', 'this', 'is', 'of', 'to', 'in', 'on', 'by', 'at', 'as', 'or', 'be', 'it', 'its', 'an'];

    public function retrieve(string $claim, string $retrievedAt): RetrievalBatch
    {
        $picked = $this->rank($claim);
        if ($picked === []) {
            return new RetrievalBatch(false, 'no_relevant_source', []);
        }

        $sources = [];
        foreach ($picked as $entry) {
            $url = (string) $entry['url'];
            try {
                $response = Http::timeout(8)
                    ->withOptions(['allow_redirects' => false])
                    ->accept('text/html, text/plain')
                    ->get($url);
            } catch (Throwable) {
                return new RetrievalBatch(false, 'timeout', []);
            }
            if (! $response->successful()) {
                return new RetrievalBatch(false, 'http', []);
            }
            $type = strtolower($response->header('Content-Type'));
            if ($type !== '' && ! str_contains($type, 'text/html') && ! str_contains($type, 'text/plain') && ! str_contains($type, 'application/xhtml')) {
                return new RetrievalBatch(false, 'http', []);
            }
            $html = mb_substr($response->body(), 0, 100_000);
            $sources[] = new RetrievedSource(
                $url,
                $this->title($html, $url),
                $this->metaDate($html, 'article:published_time'),
                $this->metaDate($html, 'article:modified_time'),
                $this->plainText($html),
            );
        }

        return new RetrievalBatch(true, null, $sources);
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function rank(string $claim): array
    {
        $catalog = config('clearit.verify.sources');
        if (! is_array($catalog)) {
            return [];
        }
        $tokens = $this->topicTokens($claim);
        $ranked = [];
        foreach (array_values($catalog) as $index => $entry) {
            if (! is_array($entry) || ! is_string($entry['url'] ?? null) || ! SafeUrl::allowed($entry['url'])) {
                continue;
            }
            $topics = [];
            foreach (is_array($entry['topics'] ?? null) ? $entry['topics'] : [] as $topic) {
                $topics[] = strtolower((string) $topic);
            }
            $overlap = count(array_intersect($tokens, $topics));
            if ($overlap === 0) {
                continue;
            }
            $authority = $entry['authority'] ?? 'secondary';
            $weight = ($authority === 'official' ? 100 : ($authority === 'primary' ? 50 : 10)) + $overlap;
            $ranked[] = ['weight' => $weight, 'index' => $index, 'entry' => $entry];
        }
        usort($ranked, static fn (array $left, array $right): int => $right['weight'] <=> $left['weight'] ?: $left['index'] <=> $right['index']);

        return array_map(
            static fn (array $row): array => $row['entry'],
            array_slice($ranked, 0, 3),
        );
    }

    /**
     * @return list<string>
     */
    private function topicTokens(string $claim): array
    {
        preg_match_all('/[a-z0-9]{3,}/i', strtolower($claim), $matches);
        $tokens = [];
        foreach ($matches[0] as $token) {
            if (in_array($token, self::STOP, true) || preg_match('/^\d+$/', $token) === 1) {
                continue;
            }
            $tokens[$token] = true;
        }

        return array_keys($tokens);
    }

    private function plainText(string $html): string
    {
        $without = preg_replace('/<title\b[^>]*>.*?<\/title>/is', ' ', $html) ?? $html;
        $without = preg_replace('/<(script|style)\b[^>]*>.*?<\/\1>/is', ' ', $without) ?? $without;
        $text = html_entity_decode(strip_tags($without), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $text = preg_replace('/\s+/u', ' ', $text) ?? $text;

        return mb_substr(trim($text), 0, 20_000);
    }

    private function title(string $html, string $url): string
    {
        if (preg_match('/<title[^>]*>(.*?)<\/title>/is', $html, $match) === 1) {
            $title = trim(html_entity_decode(strip_tags($match[1]), ENT_QUOTES | ENT_HTML5, 'UTF-8'));
            if ($title !== '') {
                return mb_substr($title, 0, 120);
            }
        }
        $host = parse_url($url, PHP_URL_HOST);

        return is_string($host) ? $host : 'Source';
    }

    private function metaDate(string $html, string $property): ?string
    {
        $quoted = preg_quote($property, '/');
        $patterns = [
            '/<meta[^>]+property=["\']'.$quoted.'["\'][^>]+content=["\']([^"\']+)["\']/i',
            '/<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']'.$quoted.'["\']/i',
        ];
        foreach ($patterns as $pattern) {
            if (preg_match($pattern, $html, $match) === 1 && preg_match('/^(\d{4}-\d{2}-\d{2})/', $match[1], $date) === 1) {
                return $date[1];
            }
        }

        return null;
    }
}
