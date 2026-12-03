<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Domain\Verify\SafeUrl;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class SafeUrlTest extends TestCase
{
    #[DataProvider('urls')]
    public function test_only_public_https_urls_are_allowed(string $url, bool $allowed): void
    {
        $this->assertSame($allowed, SafeUrl::allowed($url));
    }

    /**
     * @return list<array{0: string, 1: bool}>
     */
    public static function urls(): array
    {
        return [
            ['https://authority.example/vat-rates', true],
            ['http://authority.example/vat-rates', false],
            ['https://127.0.0.1/latest', false],
            ['https://10.1.1.1/vat', false],
            ['https://192.168.0.4/vat', false],
            ['https://169.254.169.254/latest', false],
            ['https://172.16.0.4/vat', false],
            ['http://127.0.0.1/latest', false],
            ['javascript:alert(1)', false],
            ['file:///etc/passwd', false],
            ['https://localhost/vat', false],
            ['https://printer.local/vat', false],
            ['https://files.internal/vat', false],
            ['https://metadata.google.internal/computeMetadata/v1/', false],
            ['https://user:secret@authority.example/vat', false],
            ['https://authority.example:8443/vat', false],
            ['https://fda.example/vat', true],
        ];
    }
}
