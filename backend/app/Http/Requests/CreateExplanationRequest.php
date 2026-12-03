<?php

declare(strict_types=1);

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class CreateExplanationRequest extends FormRequest
{
    /** @var list<string> */
    private const TOP_LEVEL = ['title', 'text', 'synthetic', 'consent', 'pages', 'locale', 'detail'];

    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:160'],
            'text' => ['required', 'string', 'max:200000'],
            'synthetic' => ['present'],
            'consent' => ['required', 'array'],
            'consent.transmitToProvider' => ['present'],
            'pages' => ['sometimes', 'array', 'max:30'],
            'pages.*.number' => ['required', 'integer', 'min:1', 'max:30', 'distinct'],
            'pages.*.text' => ['required', 'string', 'max:200000'],
            'locale' => ['sometimes', 'nullable', 'string', 'in:en,ar,fr,es,de'],
            'detail' => ['sometimes', 'string', 'in:simple,detailed'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            $payload = $this->json()->all();
            if (! is_array($payload)) {
                $validator->errors()->add('body', 'A JSON object is required.');

                return;
            }

            foreach (array_keys($payload) as $key) {
                if (! in_array($key, self::TOP_LEVEL, true)) {
                    $validator->errors()->add((string) $key, 'This field is not accepted.');
                }
            }

            if (array_key_exists('synthetic', $payload) && ! is_bool($payload['synthetic'])) {
                $validator->errors()->add('synthetic', 'Synthetic must be a boolean.');
            }

            $consent = $payload['consent'] ?? null;
            if (is_array($consent)) {
                foreach (array_keys($consent) as $key) {
                    if ($key !== 'transmitToProvider') {
                        $validator->errors()->add('consent.'.$key, 'This field is not accepted.');
                    }
                }
                if (($consent['transmitToProvider'] ?? null) !== true) {
                    $validator->errors()->add('consent.transmitToProvider', 'Explicit consent is required before transmission.');
                }
            }

            $text = $payload['text'] ?? null;
            if (is_string($text)) {
                if (! mb_check_encoding($text, 'UTF-8')) {
                    $validator->errors()->add('text', 'Text must be UTF-8.');
                }
                if (str_contains($text, "\0")) {
                    $validator->errors()->add('text', 'Text contains a null byte.');
                }
            }

            $pages = $payload['pages'] ?? null;
            if (is_array($pages) && is_string($text)) {
                $combined = 0;
                foreach ($pages as $index => $page) {
                    if (! is_array($page)) {
                        continue;
                    }
                    foreach (array_keys($page) as $key) {
                        if (! in_array($key, ['number', 'text'], true)) {
                            $validator->errors()->add("pages.{$index}.{$key}", 'This field is not accepted.');
                        }
                    }
                    if (! is_string($page['text'] ?? null)) {
                        continue;
                    }
                    $combined += mb_strlen($page['text']);
                    if (! str_contains($text, $page['text'])) {
                        $validator->errors()->add("pages.{$index}.text", 'The page text is not in the document.');
                    }
                }
                if ($combined > 200000) {
                    $validator->errors()->add('pages', 'The pages are too long.');
                }
            }
        });
    }

    /**
     * @return array{
     *     title: string,
     *     text: string,
     *     synthetic: bool,
     *     pages: list<array{number: int, text: string}>,
     *     locale: ?string,
     *     detail: string
     * }
     */
    public function safePayload(): array
    {
        $pages = [];
        foreach ($this->input('pages', []) as $page) {
            $pages[] = [
                'number' => (int) $page['number'],
                'text' => (string) $page['text'],
            ];
        }

        $locale = $this->input('locale');

        return [
            'title' => (string) $this->input('title'),
            'text' => (string) $this->input('text'),
            'synthetic' => $this->input('synthetic') === true,
            'pages' => $pages,
            'locale' => is_string($locale) ? $locale : null,
            'detail' => (string) $this->input('detail', 'simple'),
        ];
    }
}
