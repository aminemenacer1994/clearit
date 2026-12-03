<?php

declare(strict_types=1);

namespace App\Domain\Verify;

use App\Domain\Explanation\InjectionScanner;

final class ClaimAssessor
{
    private const LABELS = [
        'supported' => 'Supported by retrieved evidence',
        'conflicting' => 'Conflicting evidence',
        'insufficient' => 'Insufficient evidence',
        'unable_to_verify' => 'Unable to verify',
    ];

    /** @var list<string> */
    private const STOP = ['the', 'and', 'for', 'are', 'was', 'with', 'from', 'that', 'this', 'is', 'of', 'to', 'in', 'on', 'by', 'at', 'as', 'or', 'be', 'it', 'its', 'an'];

    public function __construct(private readonly InjectionScanner $scanner) {}

    /**
     * @return array<string, mixed>
     */
    public function closed(string $claim): array
    {
        return $this->unable(
            $claim,
            false,
            'Verify stays off until the retrieval provider, security checks, and evidence quality are validated. No source was retrieved.',
        );
    }

    /**
     * @return array<string, mixed>
     */
    public function failed(string $claim, bool $retryable, string $uncertainty): array
    {
        return $this->unable($claim, $retryable, $uncertainty);
    }

    /**
     * @return array<string, mixed>
     */
    public function assess(string $claim, RetrievalBatch $batch, string $retrievedAt): array
    {
        if ($batch->failure === 'verify_disabled') {
            return $this->closed($claim);
        }
        if (! $batch->ok) {
            $retryable = in_array($batch->failure, ['timeout', 'http'], true);
            $uncertainty = $batch->failure === 'no_relevant_source'
                ? 'No authoritative source matched this claim. No verification was recorded.'
                : 'The source could not be retrieved. You can try again. No result was invented.';

            return $this->failed($claim, $retryable, $uncertainty);
        }

        $discarded = 0;
        $judged = [];
        foreach ($batch->sources as $source) {
            if (! SafeUrl::allowed($source->url)) {
                $discarded++;

                continue;
            }
            $judged[] = $this->judge($claim, $source, $retrievedAt);
        }

        if ($judged === []) {
            return $this->unable(
                $claim,
                false,
                'Retrieved material was discarded because a link was unsafe. No verification was recorded.',
                $discarded,
            );
        }

        $usable = array_values(array_filter(
            $judged,
            static fn (array $source): bool => $source['stance'] !== 'unusable' && $source['outdated'] !== true,
        ));
        $supports = array_values(array_filter(
            $usable,
            static fn (array $source): bool => $source['stance'] === 'supports' && $source['evidence'] !== '',
        ));
        $conflicts = array_values(array_filter(
            $usable,
            static fn (array $source): bool => $source['stance'] === 'conflicts' && $source['evidence'] !== '',
        ));

        $notes = [];
        if ($discarded > 0) {
            $notes[] = 'Some retrieved material was discarded because the link was unsafe.';
        }
        if (array_filter($judged, static fn (array $source): bool => $source['stance'] === 'unusable') !== []) {
            $notes[] = 'A page contained instructions and was not used as evidence.';
        }
        if (array_filter($judged, static fn (array $source): bool => $source['outdated'] === true) !== []) {
            $notes[] = 'A source outside the evidence window was not counted as current support.';
        }

        if ($supports !== [] && $conflicts !== []) {
            $status = 'conflicting';
            $uncertainty = 'Retrieved sources do not agree. ClearIt is not choosing which source is right.';
        } elseif ($supports !== []) {
            $status = 'supported';
            $uncertainty = 'Retrieved sources contain the figure in the claim. This check does not decide a private document.';
        } elseif ($conflicts !== []) {
            $status = 'conflicting';
            $uncertainty = 'A retrieved source states a different figure from the claim. ClearIt is not choosing which one is right.';
        } elseif (array_filter($judged, static fn (array $source): bool => $source['stance'] !== 'unusable') === []) {
            $status = 'unable_to_verify';
            $uncertainty = 'A retrieved page could not be used as evidence. No verification was recorded.';
        } else {
            $status = 'insufficient';
            $uncertainty = 'The retrieved sources do not establish the claim. A missing figure or an old publication is not treated as support.';
        }

        if ($notes !== []) {
            $uncertainty .= ' '.implode(' ', $notes);
        }

        return [
            'status' => $status,
            'statusLabel' => self::LABELS[$status],
            'claim' => $claim,
            'retrievedAt' => $retrievedAt,
            'retryable' => false,
            'uncertainty' => $uncertainty,
            'sources' => $judged,
            'discarded' => $discarded,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function judge(string $claim, RetrievedSource $source, string $retrievedAt): array
    {
        $plain = $this->plain($source->body);
        $row = [
            'url' => $source->url,
            'title' => $this->title($source),
            'publishedAt' => $this->dateOrNull($source->publishedAt),
            'updatedAt' => $this->dateOrNull($source->updatedAt),
            'retrievedAt' => $retrievedAt,
            'evidence' => '',
            'stance' => 'insufficient',
            'outdated' => false,
            'note' => '',
        ];
        if ($this->scanner->suspected($source->body) || ($plain !== $source->body && $this->scanner->suspected($plain))) {
            $row['stance'] = 'unusable';
            $row['note'] = 'This page contained instructions and was not used as evidence.';

            return $row;
        }

        $outdated = $this->outdated($row['publishedAt'], $row['updatedAt'], $retrievedAt);
        $row['outdated'] = $outdated;
        $claimValues = $this->checkable($claim);
        $relevant = array_values(array_filter(
            $this->sentences($plain),
            fn (string $sentence): bool => $this->relevant($sentence, $this->topicTokens($claim)),
        ));

        if ($claimValues === []) {
            $row['note'] = 'The claim has no figure or date that can be checked against a source.';
            $row['evidence'] = $this->excerpt($relevant[0] ?? '');

            return $row;
        }

        $support = null;
        $conflict = null;
        foreach ($relevant as $sentence) {
            $values = $this->checkable($sentence);
            if ($this->containsAll($values, $claimValues)) {
                $support = $sentence;
                break;
            }
            if ($this->conflicts($values, $claimValues)) {
                $conflict = $sentence;
            }
        }

        if ($outdated) {
            $row['stance'] = 'insufficient';
            $row['note'] = 'This source is outside the evidence window, so it is not current support.';
            $row['evidence'] = $this->excerpt($support ?? $conflict ?? ($relevant[0] ?? ''));

            return $row;
        }
        if (is_string($support) && $support !== '') {
            $row['stance'] = 'supports';
            $row['evidence'] = $this->excerpt($support);
            if ($row['publishedAt'] === null && $row['updatedAt'] === null) {
                $row['note'] = 'No publication or update date was available.';
            }

            return $row;
        }
        if (is_string($conflict) && $conflict !== '') {
            $row['stance'] = 'conflicts';
            $row['evidence'] = $this->excerpt($conflict);
            $row['note'] = 'This source states a different figure for the same topic.';

            return $row;
        }

        $row['note'] = $relevant === []
            ? 'This source does not address the claim.'
            : 'This source does not state the figure in the claim.';
        $row['evidence'] = $this->excerpt($relevant[0] ?? '');

        return $row;
    }

    /**
     * @param  list<array<string, mixed>>  $sources
     * @return array<string, mixed>
     */
    private function unable(string $claim, bool $retryable, string $uncertainty, int $discarded = 0): array
    {
        return [
            'status' => 'unable_to_verify',
            'statusLabel' => self::LABELS['unable_to_verify'],
            'claim' => $claim,
            'retrievedAt' => null,
            'retryable' => $retryable,
            'uncertainty' => $uncertainty,
            'sources' => [],
            'discarded' => $discarded,
        ];
    }

    private function plain(string $body): string
    {
        $without = preg_replace('/<(script|style)\b[^>]*>.*?<\/\1>/is', ' ', $body) ?? $body;
        $text = html_entity_decode(strip_tags($without), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $text = preg_replace('/\s+/u', ' ', $text) ?? $text;

        return trim($text);
    }

    /**
     * @return list<string>
     */
    private function sentences(string $plain): array
    {
        $parts = preg_split('/(?<=[\.\!\?])\s+|\n+/u', $plain) ?: [];

        return array_values(array_filter(array_map(trim(...), $parts), static fn (string $part): bool => $part !== ''));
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

    /**
     * @param  list<string>  $topics
     */
    private function relevant(string $sentence, array $topics): bool
    {
        if ($topics === []) {
            return false;
        }
        $hits = 0;
        $haystack = strtolower($sentence);
        foreach ($topics as $topic) {
            if (preg_match('/\b'.preg_quote($topic, '/').'\b/', $haystack) === 1) {
                $hits++;
            }
        }

        return $hits >= min(2, count($topics));
    }

    /**
     * @return list<string>
     */
    private function checkable(string $text): array
    {
        $values = [];
        if (preg_match_all('/\d+(?:\.\d+)?\s*%/', $text, $percents) === 1 || isset($percents[0])) {
            foreach ($percents[0] as $raw) {
                $values[] = 'pct:'.$this->canonicalPercent($raw);
            }
        }
        if (preg_match_all('/(?:£|\$|€)\s*\d[\d,]*(?:\.\d{1,2})?|\d[\d,]*(?:\.\d{1,2})?\s*(?:GBP|USD|EUR)/i', $text, $money) === 1 || isset($money[0])) {
            foreach ($money[0] as $raw) {
                $canonical = $this->canonicalMoney($raw);
                if ($canonical !== null) {
                    $values[] = 'money:'.$canonical;
                }
            }
        }
        if (preg_match_all('/\b\d{4}-\d{2}-\d{2}\b/', $text, $dates) === 1 || isset($dates[0])) {
            foreach ($dates[0] as $raw) {
                $values[] = 'date:'.$raw;
            }
        }

        return array_values(array_unique($values));
    }

    /**
     * @param  list<string>  $haystack
     * @param  list<string>  $needles
     */
    private function containsAll(array $haystack, array $needles): bool
    {
        foreach ($needles as $needle) {
            if (! in_array($needle, $haystack, true)) {
                return false;
            }
        }

        return $needles !== [];
    }

    /**
     * @param  list<string>  $found
     * @param  list<string>  $claimValues
     */
    private function conflicts(array $found, array $claimValues): bool
    {
        if ($this->containsAll($found, $claimValues)) {
            return false;
        }
        $types = [];
        foreach ($claimValues as $value) {
            $types[explode(':', $value, 2)[0]] = true;
        }
        foreach ($found as $value) {
            $type = explode(':', $value, 2)[0];
            if (isset($types[$type]) && ! in_array($value, $claimValues, true)) {
                return true;
            }
        }

        return false;
    }

    private function canonicalPercent(string $raw): string
    {
        $number = (float) str_replace(['%', ' '], '', $raw);
        if (abs($number - round($number)) < 0.001) {
            return (string) (int) round($number);
        }

        return rtrim(rtrim(number_format($number, 2, '.', ''), '0'), '.');
    }

    private function canonicalMoney(string $raw): ?string
    {
        if (preg_match('/(£|\$|€|GBP|USD|EUR)\s*([0-9][0-9,]*)(?:\.([0-9]{1,2}))?/i', $raw, $match) !== 1) {
            if (preg_match('/([0-9][0-9,]*)(?:\.([0-9]{1,2}))?\s*(£|\$|€|GBP|USD|EUR)/i', $raw, $match) !== 1) {
                return null;
            }
            $symbol = $match[3] ?? '';
            $whole = $match[1] ?? '';
            $fraction = $match[2] ?? '';
        } else {
            $symbol = $match[1] ?? '';
            $whole = $match[2] ?? '';
            $fraction = $match[3] ?? '';
        }
        $currency = match (strtoupper($symbol)) {
            '£', 'GBP' => 'GBP',
            '$', 'USD' => 'USD',
            '€', 'EUR' => 'EUR',
            default => null,
        };
        if ($currency === null || $whole === '') {
            return null;
        }
        $minor = ((int) str_replace(',', '', $whole)) * 100 + (int) str_pad(substr($fraction, 0, 2), 2, '0');

        return $currency.':'.$minor;
    }

    private function outdated(?string $published, ?string $updated, string $retrievedAt): bool
    {
        $stamp = $updated ?? $published;
        if ($stamp === null) {
            return false;
        }
        $window = max(1, (int) config('clearit.verify.outdated_after_days', 540));
        $retrieved = strtotime($retrievedAt.' UTC');
        $source = strtotime($stamp.' UTC');
        if ($retrieved === false || $source === false) {
            return false;
        }

        return ($retrieved - $source) > ($window * 86400);
    }

    private function dateOrNull(?string $value): ?string
    {
        if ($value !== null && preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) === 1) {
            return $value;
        }

        return null;
    }

    private function title(RetrievedSource $source): string
    {
        $title = trim(strip_tags($source->title));
        if ($title === '') {
            $host = parse_url($source->url, PHP_URL_HOST);

            return is_string($host) ? $host : 'Source';
        }

        return mb_substr($title, 0, 120);
    }

    private function excerpt(string $sentence): string
    {
        $trimmed = trim($sentence);
        if ($trimmed === '') {
            return '';
        }

        return mb_substr($trimmed, 0, 240);
    }
}
