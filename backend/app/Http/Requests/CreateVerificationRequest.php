<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Domain\Verify\QueryGuard;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class CreateVerificationRequest extends FormRequest
{
    /** @var list<string> */
    private const TOP_LEVEL = ['claim', 'consent'];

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
            'claim' => ['required', 'string', 'max:160'],
            'consent' => ['required', 'array'],
            'consent.transmitQuery' => ['present'],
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

            $consent = $payload['consent'] ?? null;
            if (is_array($consent)) {
                foreach (array_keys($consent) as $key) {
                    if ($key !== 'transmitQuery') {
                        $validator->errors()->add('consent.'.$key, 'This field is not accepted.');
                    }
                }
                if (($consent['transmitQuery'] ?? null) !== true) {
                    $validator->errors()->add('consent.transmitQuery', 'Explicit consent is required before a query is sent.');
                }
            }

            $claim = $payload['claim'] ?? null;
            if (is_string($claim)) {
                $reason = app(QueryGuard::class)->rejectReason($claim);
                if ($reason !== null) {
                    $validator->errors()->add('claim', $reason);
                }
            }
        });
    }

    public function claim(): string
    {
        return app(QueryGuard::class)->normalise((string) $this->input('claim'));
    }
}
