<?php

declare(strict_types=1);

namespace App\Domain\Explanation;

use App\Exceptions\SchemaException;

/**
 * Strict object validation. Unknown fields are rejected and values are not coerced.
 * This is the server-side equivalent of a Zod strict schema.
 */
final class StrictSchema
{
    /**
     * @param  array<string, mixed>  $schema
     */
    public function parse(mixed $data, array $schema, string $path = '$'): mixed
    {
        if (($schema['nullable'] ?? false) === true && $data === null) {
            return null;
        }

        return match ($schema['type']) {
            'object' => $this->object($data, $schema, $path),
            'array' => $this->list($data, $schema, $path),
            'string' => $this->string($data, $schema, $path),
            'int' => $this->int($data, $schema, $path),
            'bool' => $this->bool($data, $schema, $path),
            default => throw new SchemaException("Unknown schema type at {$path}."),
        };
    }

    /**
     * @param  array<string, mixed>  $schema
     * @return array<string, mixed>
     */
    private function object(mixed $data, array $schema, string $path): array
    {
        if (! is_array($data) || (array_is_list($data) && $data !== [])) {
            throw new SchemaException("Expected an object at {$path}.");
        }

        if (array_is_list($data)) {
            $data = [];
        }

        /** @var array<string, array<string, mixed>> $properties */
        $properties = $schema['properties'];
        $required = $schema['required'] ?? [];
        $unknown = array_values(array_diff(array_keys($data), array_keys($properties)));
        if ($unknown !== []) {
            throw new SchemaException("Unexpected field {$unknown[0]} at {$path}.");
        }

        $parsed = [];
        foreach ($properties as $name => $child) {
            if (! array_key_exists($name, $data)) {
                if (in_array($name, $required, true)) {
                    throw new SchemaException("Missing field {$name} at {$path}.");
                }

                continue;
            }

            $parsed[$name] = $this->parse($data[$name], $child, "{$path}.{$name}");
        }

        return $parsed;
    }

    /**
     * @param  array<string, mixed>  $schema
     * @return list<mixed>
     */
    private function list(mixed $data, array $schema, string $path): array
    {
        if (! is_array($data) || ! array_is_list($data)) {
            throw new SchemaException("Expected an array at {$path}.");
        }

        $count = count($data);
        $min = $schema['min'] ?? 0;
        $max = $schema['max'] ?? 100;
        if ($count < $min || $count > $max) {
            throw new SchemaException("Invalid item count at {$path}.");
        }

        $parsed = [];
        foreach ($data as $index => $item) {
            $parsed[] = $this->parse($item, $schema['items'], "{$path}[{$index}]");
        }

        return $parsed;
    }

    /**
     * @param  array<string, mixed>  $schema
     */
    private function string(mixed $data, array $schema, string $path): string
    {
        if (! is_string($data)) {
            throw new SchemaException("Expected a string at {$path}.");
        }

        $length = mb_strlen($data);
        if ($length < ($schema['minLength'] ?? 0) || $length > ($schema['maxLength'] ?? 8000)) {
            throw new SchemaException("Invalid string length at {$path}.");
        }

        if (isset($schema['enum']) && ! in_array($data, $schema['enum'], true)) {
            throw new SchemaException("Unexpected value at {$path}.");
        }

        return $data;
    }

    /**
     * @param  array<string, mixed>  $schema
     */
    private function int(mixed $data, array $schema, string $path): int
    {
        if (! is_int($data)) {
            throw new SchemaException("Expected an integer at {$path}.");
        }

        if ($data < ($schema['min'] ?? PHP_INT_MIN) || $data > ($schema['max'] ?? PHP_INT_MAX)) {
            throw new SchemaException("Integer out of range at {$path}.");
        }

        return $data;
    }

    private function bool(mixed $data, array $schema, string $path): bool
    {
        if (! is_bool($data)) {
            throw new SchemaException("Expected a boolean at {$path}.");
        }

        return $data;
    }
}
