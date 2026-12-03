<?php

declare(strict_types=1);

namespace App\Domain\Explanation;

final class LocalExtractor
{
    /** @var list<string> */
    private const CAVEATS = ['only if', 'unless', 'provided that', 'except', 'penalty', 'not valid'];

    public function __construct(
        private readonly EvidenceVerifier $evidence,
        private readonly CalculationVerifier $calculations,
    ) {}

    /**
     * @param  list<array{number: int, text: string}>  $pages
     * @return array{cards: list<array<string, mixed>>, warningCodes: list<string>}
     */
    public function extract(string $document, array $pages): array
    {
        $cards = [];
        $index = 0;
        foreach ($this->sentences($document) as $sentence) {
            $facts = $this->facts($sentence['text']);
            if ($facts === []) {
                continue;
            }
            $index++;
            $cards[] = $this->card($document, $pages, $sentence, $facts, $index);
        }

        $cards = $this->attachCalculation($document, $cards);

        return ['cards' => $cards, 'warningCodes' => []];
    }

    /**
     * @return list<array{text: string, start: int, end: int}>
     */
    public function sentences(string $document): array
    {
        $length = mb_strlen($document, 'UTF-8');
        $spans = [];
        $start = 0;

        for ($index = 0; $index < $length; $index++) {
            $char = mb_substr($document, $index, 1, 'UTF-8');
            $previous = $index > 0 ? mb_substr($document, $index - 1, 1, 'UTF-8') : '';
            $next = $index + 1 < $length ? mb_substr($document, $index + 1, 1, 'UTF-8') : '';
            $decimalPoint = $char === '.' && preg_match('/\d/u', $previous) === 1 && preg_match('/\d/u', $next) === 1;
            $boundary = ($char === "\n" || $char === '!' || $char === '?' || ($char === '.' && ! $decimalPoint));
            if (! $boundary && $index !== $length - 1) {
                continue;
            }

            $raw = mb_substr($document, $start, $index - $start + 1, 'UTF-8');
            $leading = mb_strlen($raw, 'UTF-8') - mb_strlen(ltrim($raw), 'UTF-8');
            $core = trim($raw);
            if ($core !== '') {
                $coreStart = $start + $leading;
                $spans[] = [
                    'text' => $core,
                    'start' => $coreStart,
                    'end' => $coreStart + mb_strlen($core, 'UTF-8'),
                ];
            }
            $start = $index + 1;
        }

        return $spans;
    }

    /**
     * @param  array{text: string, start: int, end: int}  $sentence
     * @param  list<array{kind: string, factType: string, text: string, amount: ?string, unit: ?string, verified: bool}>  $facts
     * @param  list<array{number: int, text: string}>  $pages
     * @return array<string, mixed>
     */
    private function card(string $document, array $pages, array $sentence, array $facts, int $index): array
    {
        $lower = mb_strtolower($sentence['text']);
        $caveat = $this->hasCaveat($lower);
        $shorter = $facts[0]['text'];
        $variants = $caveat || $shorter === $sentence['text']
            ? [$sentence['text'], $sentence['text']]
            : [$sentence['text'], $shorter];

        $page = null;
        foreach ($pages as $candidate) {
            if (str_contains($candidate['text'], $sentence['text'])) {
                $page = $candidate['number'];
                break;
            }
        }

        $evidenceId = 'local_ev_'.$index;
        $uncertainty = str_contains($lower, 'section')
            ? 'The document names another section that is not included in this text.'
            : '';

        return [
            'category' => $this->category($lower),
            'heading' => $this->heading($facts),
            'explanation' => $sentence['text'],
            'simplerVariants' => $variants,
            'materialFacts' => array_map(function (array $fact) use ($evidenceId): array {
                $fact['evidenceIds'] = [$evidenceId];

                return $fact;
            }, $facts),
            'evidence' => [[
                'id' => $evidenceId,
                'excerpt' => $sentence['text'],
                'page' => $page,
                'startOffset' => $sentence['start'],
                'endOffset' => $sentence['end'],
                'available' => $this->evidence->slice($document, $sentence['start'], $sentence['end']) === $sentence['text'],
            ]],
            'uncertainty' => $uncertainty,
            'warnings' => array_values(array_filter([
                $caveat ? 'The condition in the source sentence limits when this applies.' : null,
                $variants[0] === $variants[1] ? 'The simpler wording stays with the source sentence so a condition is not dropped.' : null,
            ])),
        ];
    }

    /**
     * @param  list<array<string, mixed>>  $cards
     * @return list<array<string, mixed>>
     */
    private function attachCalculation(string $document, array $cards): array
    {
        $money = $this->singleMatch($document, '/(?:GBP|USD|EUR|£|\$|€)\s*(\d[\d,]*(?:\.\d{1,2})?)|(\d[\d,]*(?:\.\d{1,2})?)\s*(?:GBP|USD|EUR)/u');
        $percent = $this->singleMatch($document, '/(\d+(?:\.\d+)?)\s+percent/iu');
        if ($money === null || $percent === null) {
            return $cards;
        }

        $moneySentence = $this->sentenceContaining($document, $money['raw']);
        $percentSentence = $this->sentenceContaining($document, $percent['raw'].' percent')
            ?? $this->sentenceContaining($document, $percent['raw']);
        if ($moneySentence === null || $percentSentence === null) {
            return $cards;
        }

        $linked = $moneySentence === $percentSentence
            || (str_contains(mb_strtolower($moneySentence), 'rent') && str_contains(mb_strtolower($percentSentence), 'rent'));
        if (! $linked) {
            return $cards;
        }

        $unit = 'GBP';
        if (preg_match('/USD|\$/u', $moneySentence) === 1) {
            $unit = 'USD';
        } elseif (preg_match('/EUR|€/u', $moneySentence) === 1) {
            $unit = 'EUR';
        }

        $amount = str_replace(',', '', $money['raw']);
        $expression = '('.$amount.' * (100 + '.$percent['raw'].')) / 100';
        $verified = $this->calculations->verify($document, [
            'id' => 'local_calc_1',
            'expression' => $expression,
            'result' => '0',
            'unit' => $unit,
            'inputs' => [
                ['raw' => $money['raw'], 'startOffset' => $money['offset'], 'percent' => false],
                ['raw' => $percent['raw'], 'startOffset' => $percent['offset'], 'percent' => true],
            ],
        ]);
        if ($verified === null) {
            return $cards;
        }

        foreach ($cards as &$card) {
            foreach ($card['evidence'] as $item) {
                if (! str_contains($item['excerpt'], $money['raw'])) {
                    continue;
                }
                $card['materialFacts'][] = [
                    'kind' => 'calculation',
                    'factType' => 'price',
                    'text' => 'Calculated '.$unit.' '.$verified['result'].' from '.$verified['expression'].'.',
                    'amount' => $verified['result'],
                    'unit' => $unit,
                    'evidenceIds' => [$item['id']],
                    'verified' => true,
                ];

                return $cards;
            }
        }

        return $cards;
    }

    /**
     * @return list<array{kind: string, factType: string, text: string, amount: ?string, unit: ?string, verified: bool}>
     */
    private function facts(string $sentence): array
    {
        $facts = [];
        $lower = mb_strtolower($sentence);

        if (preg_match('/(?:GBP|USD|EUR|£|\$|€)\s*\d[\d,]*(?:\.\d{1,2})?|\d[\d,]*(?:\.\d{1,2})?\s*(?:GBP|USD|EUR)/u', $sentence, $match) === 1) {
            $facts[] = $this->fact('price', $match[0], $this->amount($match[0]), $this->unit($match[0]));
        }

        if (preg_match('/\d+\s+days?\b|\d{4}-\d{2}-\d{2}|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+\d{4}/iu', $sentence, $match) === 1) {
            $facts[] = $this->fact('date', $match[0], null, null);
        }

        if (preg_match('/\b(shall|must|required)\b/iu', $sentence) === 1) {
            $facts[] = $this->fact('obligation', $sentence, null, null);
        }

        if ($this->hasCaveat($lower)) {
            $facts[] = $this->fact('condition', $sentence, null, null);
        }

        if (preg_match('/\bmay\b|can appeal|you can/iu', $sentence) === 1 && ! $this->hasCaveat($lower)) {
            $facts[] = $this->fact('option', $sentence, null, null);
        }

        return $facts;
    }

    /**
     * @return array{kind: string, factType: string, text: string, amount: ?string, unit: ?string, verified: bool}
     */
    private function fact(string $type, string $text, ?string $amount, ?string $unit): array
    {
        return [
            'kind' => 'document_fact',
            'factType' => $type,
            'text' => $text,
            'amount' => $amount,
            'unit' => $unit,
            'verified' => true,
        ];
    }

    /**
     * @param  list<array{factType: string}>  $facts
     */
    private function heading(array $facts): string
    {
        $types = array_column($facts, 'factType');
        foreach (['condition', 'obligation', 'price', 'date', 'option'] as $type) {
            if (in_array($type, $types, true)) {
                return match ($type) {
                    'condition' => 'Condition in the document',
                    'obligation' => 'Obligation in the document',
                    'price' => 'Amount in the document',
                    'date' => 'Time period in the document',
                    'option' => 'Option in the document',
                };
            }
        }

        return 'Statement in the document';
    }

    private function category(string $lower): string
    {
        return match (true) {
            str_contains($lower, 'rent') || str_contains($lower, 'landlord') || str_contains($lower, 'lease') => 'Housing',
            str_contains($lower, 'insur') || str_contains($lower, 'claim') => 'Insurance',
            str_contains($lower, 'tax') => 'Tax',
            str_contains($lower, 'meter') || str_contains($lower, 'utility') || str_contains($lower, 'bill') => 'Utilities',
            default => 'Document',
        };
    }

    private function hasCaveat(string $lower): bool
    {
        foreach (self::CAVEATS as $caveat) {
            if (str_contains($lower, $caveat)) {
                return true;
            }
        }

        return false;
    }

    /**
     * @return array{raw: string, offset: int}|null
     */
    private function singleMatch(string $document, string $pattern): ?array
    {
        preg_match_all($pattern, $document, $matches, PREG_OFFSET_CAPTURE | PREG_SET_ORDER);
        if (count($matches) !== 1) {
            return null;
        }

        $chosen = null;
        foreach ($matches[0] as $index => $group) {
            if ($index === 0 || ($group[0] ?? '') === '' || ($group[1] ?? -1) < 0) {
                continue;
            }
            $chosen = $group;
            break;
        }
        if ($chosen === null) {
            return null;
        }

        return [
            'raw' => $chosen[0],
            'offset' => mb_strlen(substr($document, 0, $chosen[1]), 'UTF-8'),
        ];
    }

    private function sentenceContaining(string $document, string $needle): ?string
    {
        foreach ($this->sentences($document) as $sentence) {
            if (str_contains($sentence['text'], $needle)) {
                return $sentence['text'];
            }
        }

        return null;
    }

    private function amount(string $text): ?string
    {
        if (preg_match('/\d[\d,]*(?:\.\d{1,2})?/', $text, $match) !== 1) {
            return null;
        }

        return str_replace(',', '', $match[0]);
    }

    private function unit(string $text): ?string
    {
        return match (true) {
            str_contains($text, 'USD') || str_contains($text, '$') => 'USD',
            str_contains($text, 'EUR') || str_contains($text, '€') => 'EUR',
            str_contains($text, 'GBP') || str_contains($text, '£') => 'GBP',
            default => null,
        };
    }
}
