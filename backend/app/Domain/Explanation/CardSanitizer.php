<?php

declare(strict_types=1);

namespace App\Domain\Explanation;

final class CardSanitizer
{
    /** @var list<string> */
    private const CAVEATS = ['only if', 'unless', 'provided that', 'except', 'penalty', 'not valid'];

    public function __construct(private readonly NumberGuard $numbers) {}

    /**
     * @param  array<string, mixed>  $card
     * @param  list<string>  $allowedNumbers
     * @return array<string, mixed>|null
     */
    public function sanitize(array $card, array $allowedNumbers): ?array
    {
        $evidence = array_values(array_filter(
            $card['evidence'],
            static fn (array $item): bool => ($item['available'] ?? false) === true && $item['excerpt'] !== '',
        ));
        if ($evidence === []) {
            return null;
        }

        $excerpts = array_map(static fn (array $item): string => $item['excerpt'], $evidence);
        $required = [];
        foreach ($excerpts as $excerpt) {
            foreach ($this->numbers->extract($excerpt) as $number) {
                $required[] = $number;
            }
        }

        $facts = [];
        foreach ($card['materialFacts'] as $fact) {
            if ($fact['kind'] === 'document_fact') {
                $quoted = false;
                foreach ($excerpts as $excerpt) {
                    if (str_contains($excerpt, $fact['text'])) {
                        $quoted = true;
                        break;
                    }
                }
                if (! $quoted || $this->numbers->disallowed($fact['text'], $allowedNumbers) !== []) {
                    continue;
                }
                $fact['verified'] = true;
                $fact['evidenceIds'] = $this->keptEvidenceIds($fact['evidenceIds'] ?? [], $evidence);
                $facts[] = $fact;
            } elseif ($fact['kind'] === 'calculation' && ($fact['verified'] ?? false) === true) {
                $fact['evidenceIds'] = $this->keptEvidenceIds($fact['evidenceIds'] ?? [], $evidence);
                if ($fact['evidenceIds'] === []) {
                    $fact['evidenceIds'] = array_map(static fn (array $item): string => $item['id'], $evidence);
                }
                if (isset($fact['amount']) && is_string($fact['amount'])) {
                    $required[] = $fact['amount'];
                    $allowedNumbers[] = $fact['amount'];
                }
                $facts[] = $fact;
            } elseif ($fact['kind'] === 'inference' && ($card['uncertainty'] ?? '') !== '') {
                if ($this->numbers->disallowed($fact['text'], $allowedNumbers) !== []) {
                    continue;
                }
                $fact['verified'] = false;
                $fact['evidenceIds'] = $this->keptEvidenceIds($fact['evidenceIds'] ?? [], $evidence);
                $facts[] = $fact;
            }
        }

        if ($facts === []) {
            return null;
        }

        $allowed = array_values(array_unique([...$allowedNumbers, ...$required]));
        $required = array_values(array_unique($required));
        $fallback = $excerpts[0];
        $card['explanation'] = $this->field($card['explanation'], $fallback, $required, $allowed, $excerpts);
        $card['simplerVariants'][0] = $this->field($card['simplerVariants'][0], $fallback, $required, $allowed, $excerpts);
        $card['simplerVariants'][1] = $this->field($card['simplerVariants'][1], $fallback, $required, $allowed, $excerpts);
        if ($this->numbers->disallowed((string) $card['heading'], $allowed) !== []) {
            $card['heading'] = 'Statement in the document';
        }
        if ($this->numbers->disallowed((string) $card['uncertainty'], $allowed) !== []) {
            $card['uncertainty'] = '';
        }

        $warnings = [];
        foreach ($card['warnings'] as $warning) {
            if ($this->numbers->disallowed($warning, $allowed) === []) {
                $warnings[] = $warning;
            }
        }
        $card['warnings'] = array_slice($warnings, 0, 6);
        $card['materialFacts'] = $facts;
        $card['evidence'] = $evidence;

        return $card;
    }

    /**
     * @param  list<string>  $ids
     * @param  list<array{id: string}>  $evidence
     * @return list<string>
     */
    private function keptEvidenceIds(array $ids, array $evidence): array
    {
        $available = array_map(static fn (array $item): string => $item['id'], $evidence);

        return array_values(array_intersect($ids, $available));
    }

    /**
     * @param  list<string>  $required
     * @param  list<string>  $allowed
     * @param  list<string>  $excerpts
     */
    private function field(string $text, string $fallback, array $required, array $allowed, array $excerpts): string
    {
        if (! $this->numbers->accepts($text, $required, $allowed)) {
            return $fallback;
        }

        $lower = mb_strtolower($text);
        foreach ($excerpts as $excerpt) {
            $source = mb_strtolower($excerpt);
            foreach (self::CAVEATS as $caveat) {
                if (str_contains($source, $caveat) && ! str_contains($lower, $caveat)) {
                    return $fallback;
                }
            }
        }

        return $text;
    }
}
