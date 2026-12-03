<?php

declare(strict_types=1);

namespace App\Domain\Explanation;

final class OutputSchema
{
    /**
     * @return array<string, mixed>
     */
    public static function model(): array
    {
        $string = static fn (int $max, int $min = 0): array => [
            'type' => 'string',
            'minLength' => $min,
            'maxLength' => $max,
        ];

        return [
            'type' => 'object',
            'required' => ['cards', 'calculations', 'missingInformation', 'nextActions'],
            'properties' => [
                'cards' => [
                    'type' => 'array',
                    'min' => 0,
                    'max' => 12,
                    'items' => [
                        'type' => 'object',
                        'required' => [
                            'category',
                            'heading',
                            'explanation',
                            'simplerVariants',
                            'materialFacts',
                            'evidence',
                            'uncertainty',
                            'warnings',
                        ],
                        'properties' => [
                            'category' => $string(40, 1),
                            'heading' => $string(160, 1),
                            'explanation' => $string(2000, 1),
                            'simplerVariants' => [
                                'type' => 'array',
                                'min' => 2,
                                'max' => 2,
                                'items' => $string(2000, 1),
                            ],
                            'materialFacts' => [
                                'type' => 'array',
                                'min' => 0,
                                'max' => 20,
                                'items' => [
                                    'type' => 'object',
                                    'required' => ['kind', 'factType', 'text', 'evidenceIds'],
                                    'properties' => [
                                        'kind' => ['type' => 'string', 'minLength' => 1, 'maxLength' => 32, 'enum' => ['document_fact', 'calculation', 'inference']],
                                        'factType' => ['type' => 'string', 'minLength' => 1, 'maxLength' => 32, 'enum' => ['price', 'date', 'obligation', 'condition', 'option']],
                                        'text' => $string(500, 1),
                                        'evidenceIds' => [
                                            'type' => 'array',
                                            'min' => 0,
                                            'max' => 8,
                                            'items' => $string(40, 1),
                                        ],
                                        'calculationId' => ['type' => 'string', 'minLength' => 1, 'maxLength' => 40, 'nullable' => true],
                                    ],
                                ],
                            ],
                            'evidence' => [
                                'type' => 'array',
                                'min' => 0,
                                'max' => 20,
                                'items' => [
                                    'type' => 'object',
                                    'required' => ['id', 'excerpt', 'page', 'startOffset', 'endOffset'],
                                    'properties' => [
                                        'id' => $string(40, 1),
                                        'excerpt' => $string(2000, 1),
                                        'page' => ['type' => 'int', 'min' => 1, 'max' => 30, 'nullable' => true],
                                        'startOffset' => ['type' => 'int', 'min' => 0, 'max' => 200000],
                                        'endOffset' => ['type' => 'int', 'min' => 0, 'max' => 200000],
                                    ],
                                ],
                            ],
                            'uncertainty' => $string(500, 0),
                            'warnings' => [
                                'type' => 'array',
                                'min' => 0,
                                'max' => 8,
                                'items' => $string(200, 1),
                            ],
                        ],
                    ],
                ],
                'calculations' => [
                    'type' => 'array',
                    'min' => 0,
                    'max' => 8,
                    'items' => [
                        'type' => 'object',
                        'required' => ['id', 'expression', 'result', 'unit', 'inputs'],
                        'properties' => [
                            'id' => $string(40, 1),
                            'expression' => $string(80, 1),
                            'result' => $string(40, 1),
                            'unit' => $string(16, 0),
                            'inputs' => [
                                'type' => 'array',
                                'min' => 1,
                                'max' => 8,
                                'items' => [
                                    'type' => 'object',
                                    'required' => ['raw', 'startOffset', 'percent'],
                                    'properties' => [
                                        'raw' => $string(32, 1),
                                        'startOffset' => ['type' => 'int', 'min' => 0, 'max' => 200000],
                                        'percent' => ['type' => 'bool'],
                                    ],
                                ],
                            ],
                        ],
                    ],
                ],
                'missingInformation' => [
                    'type' => 'array',
                    'min' => 0,
                    'max' => 8,
                    'items' => $string(200, 1),
                ],
                'nextActions' => [
                    'type' => 'array',
                    'min' => 0,
                    'max' => 6,
                    'items' => [
                        'type' => 'object',
                        'required' => ['label'],
                        'properties' => [
                            'label' => $string(180, 1),
                            'requiresUserApproval' => ['type' => 'bool'],
                        ],
                    ],
                ],
            ],
        ];
    }
}
