<?php

declare(strict_types=1);

namespace App\Domain\Explanation;

final class EvidenceVerifier
{
    /**
     * @param  list<array{number: int, text: string}>  $pages
     * @param  array{id: string, excerpt: string, page: int|null, startOffset: int, endOffset: int}  $evidence
     * @return array{id: string, excerpt: string, page: int|null, startOffset: int, endOffset: int, available: bool}
     */
    public function verify(string $document, array $pages, array $evidence): array
    {
        $unavailable = [
            'id' => $evidence['id'],
            'excerpt' => '',
            'page' => null,
            'startOffset' => 0,
            'endOffset' => 0,
            'available' => false,
        ];

        $excerpt = $evidence['excerpt'];
        if ($excerpt === '' || ! str_contains($document, $excerpt)) {
            return $unavailable;
        }

        $start = $evidence['startOffset'];
        $end = $evidence['endOffset'];
        $slice = $this->slice($document, $start, $end);
        if ($slice !== $excerpt) {
            $found = mb_strpos($document, $excerpt, 0, 'UTF-8');
            if ($found === false) {
                return $unavailable;
            }
            $second = mb_strpos($document, $excerpt, $found + 1, 'UTF-8');
            if ($second !== false) {
                return $unavailable;
            }
            $start = $found;
            $end = $found + mb_strlen($excerpt, 'UTF-8');
        }

        $page = $evidence['page'];
        if ($pages !== []) {
            $matchedPage = null;
            foreach ($pages as $candidate) {
                if (str_contains($candidate['text'], $excerpt)) {
                    $matchedPage = $candidate['number'];
                    break;
                }
            }
            if ($matchedPage === null) {
                return $unavailable;
            }
            if ($page !== null && $page !== $matchedPage) {
                return $unavailable;
            }
            $page = $matchedPage;
        }

        return [
            'id' => $evidence['id'],
            'excerpt' => $excerpt,
            'page' => $page,
            'startOffset' => $start,
            'endOffset' => $end,
            'available' => true,
        ];
    }

    public function slice(string $document, int $start, int $end): string
    {
        if ($start < 0 || $end <= $start || $end > mb_strlen($document, 'UTF-8')) {
            return '';
        }

        return mb_substr($document, $start, $end - $start, 'UTF-8');
    }
}
