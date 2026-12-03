<?php

declare(strict_types=1);

namespace App\Domain\Explanation;

use App\Exceptions\SchemaException;
use JsonException;

final class ModelOutputReader
{
    public function __construct(
        private readonly StrictSchema $schema,
        private readonly EvidenceVerifier $evidence,
        private readonly CalculationVerifier $calculations,
        private readonly CardSanitizer $sanitizer,
        private readonly NumberGuard $numbers,
    ) {}

    /**
     * @param  list<array{number: int, text: string}>  $pages
     * @return array{cards: list<array<string, mixed>>, missingInformation: list<string>, nextActions: list<array<string, mixed>>, rejectedCalculations: int}
     */
    public function read(string $raw, string $document, array $pages): array
    {
        $parsed = $this->schema->parse($this->decode($raw), OutputSchema::model());
        $verified = [];
        foreach ($parsed['calculations'] as $calculation) {
            $result = $this->calculations->verify($document, $calculation);
            if ($result !== null) {
                $verified[$calculation['id']] = $result;
            }
        }

        $allowed = $this->numbers->extract($document);
        $cards = [];
        foreach ($parsed['cards'] as $card) {
            $evidence = [];
            foreach ($card['evidence'] as $item) {
                $evidence[] = $this->evidence->verify($document, $pages, $item);
            }

            $facts = [];
            foreach ($card['materialFacts'] as $fact) {
                if ($fact['kind'] === 'calculation') {
                    $calculation = $verified[$fact['calculationId'] ?? ''] ?? null;
                    if ($calculation === null) {
                        continue;
                    }
                    $facts[] = [
                        'kind' => 'calculation',
                        'factType' => 'price',
                        'text' => trim('Calculated '.($calculation['unit'] !== '' ? $calculation['unit'].' ' : '').$calculation['result'].' from '.$calculation['expression'].'.'),
                        'amount' => $calculation['result'],
                        'unit' => $calculation['unit'] !== '' ? $calculation['unit'] : null,
                        'evidenceIds' => $fact['evidenceIds'],
                        'verified' => true,
                    ];

                    continue;
                }

                $facts[] = [
                    'kind' => $fact['kind'],
                    'factType' => $fact['factType'],
                    'text' => $fact['text'],
                    'amount' => null,
                    'unit' => null,
                    'evidenceIds' => $fact['evidenceIds'],
                    'verified' => false,
                ];
            }

            $card['evidence'] = $evidence;
            $card['materialFacts'] = $facts;
            $clean = $this->sanitizer->sanitize($card, $allowed);
            if ($clean !== null) {
                $cards[] = $clean;
            }
        }

        return [
            'cards' => $cards,
            'missingInformation' => $parsed['missingInformation'],
            'nextActions' => $parsed['nextActions'],
            'rejectedCalculations' => count($parsed['calculations']) - count($verified),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function decode(string $raw): array
    {
        $trimmed = trim($raw);
        if (str_starts_with($trimmed, '```')) {
            $trimmed = preg_replace('/^```(?:json)?\s*|\s*```$/', '', $trimmed) ?? $trimmed;
            $trimmed = trim($trimmed);
        }

        try {
            $decoded = json_decode($trimmed, true, 32, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            throw new SchemaException('Model output is not JSON.');
        }

        if (! is_array($decoded)) {
            throw new SchemaException('Model output is not an object.');
        }

        return $decoded;
    }
}
