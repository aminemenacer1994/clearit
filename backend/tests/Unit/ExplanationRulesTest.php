<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Domain\Explanation\CalculationVerifier;
use App\Domain\Explanation\EvidenceVerifier;
use App\Domain\Explanation\NumberGuard;
use App\Domain\Explanation\OutputSchema;
use App\Domain\Explanation\StrictSchema;
use App\Domain\Security\LogRedactor;
use App\Exceptions\SchemaException;
use Tests\TestCase;

class ExplanationRulesTest extends TestCase
{
    public function test_schema_rejects_unknown_fields_and_coercion(): void
    {
        $schema = new StrictSchema;
        $valid = [
            'cards' => [],
            'calculations' => [],
            'missingInformation' => [],
            'nextActions' => [],
        ];
        $schema->parse($valid, OutputSchema::model());

        $this->expectException(SchemaException::class);
        $schema->parse([...$valid, 'confidence' => 0.99], OutputSchema::model());
    }

    public function test_schema_rejects_numeric_strings(): void
    {
        $schema = new StrictSchema;

        $this->expectException(SchemaException::class);
        $schema->parse([
            'cards' => [[
                'category' => 'Housing',
                'heading' => 'Notice',
                'explanation' => 'Sixty days.',
                'simplerVariants' => ['Sixty days.', '60 days.'],
                'materialFacts' => [],
                'evidence' => [[
                    'id' => 'e1',
                    'excerpt' => '60 days',
                    'page' => null,
                    'startOffset' => '0',
                    'endOffset' => 7,
                ]],
                'uncertainty' => '',
                'warnings' => [],
            ]],
            'calculations' => [],
            'missingInformation' => [],
            'nextActions' => [],
        ], OutputSchema::model());
    }

    public function test_calculation_uses_the_server_result(): void
    {
        $document = 'Rent is GBP 1200 and an increase of 5 percent applies to the rent.';
        $verifier = new CalculationVerifier(new NumberGuard);
        $result = $verifier->verify($document, [
            'id' => 'c1',
            'expression' => '(1200 * (100 + 5)) / 100',
            'result' => '9999',
            'unit' => 'GBP',
            'inputs' => [
                ['raw' => '1200', 'startOffset' => mb_strpos($document, '1200'), 'percent' => false],
                ['raw' => '5', 'startOffset' => mb_strpos($document, '5 percent'), 'percent' => true],
            ],
        ]);

        $this->assertNotNull($result);
        $this->assertSame('1260', $result['result']);
        $this->assertNull($verifier->verify($document, [
            'id' => 'c2',
            'expression' => '1200 * 9',
            'result' => '10800',
            'unit' => 'GBP',
            'inputs' => [
                ['raw' => '1200', 'startOffset' => mb_strpos($document, '1200'), 'percent' => false],
            ],
        ]));
    }

    public function test_evidence_rejects_a_quotation_that_is_not_in_the_document(): void
    {
        $result = (new EvidenceVerifier)->verify('The rent is GBP 1200.', [], [
            'id' => 'e1',
            'excerpt' => 'The deposit is GBP 5000.',
            'page' => null,
            'startOffset' => 0,
            'endOffset' => 24,
        ]);

        $this->assertFalse($result['available']);
        $this->assertSame('', $result['excerpt']);
    }

    public function test_logs_redact_document_fields_and_secrets(): void
    {
        $redacted = (new LogRedactor)->redact([
            'job_id' => 'job_1',
            'text' => 'Monthly rent is GBP 1200.',
            'nested' => ['excerpt' => 'sixty (60) days', 'status' => 'completed'],
            'note' => 'Authorization: Bearer cit_'.str_repeat('ab', 20),
        ]);

        $encoded = json_encode($redacted);
        $this->assertIsString($encoded);
        $this->assertStringNotContainsString('GBP 1200', $encoded);
        $this->assertStringNotContainsString('sixty (60)', $encoded);
        $this->assertStringNotContainsString('cit_', $encoded);
        $this->assertSame('completed', $redacted['nested']['status']);
        $this->assertSame('[redacted]', $redacted['text']);
    }
}
