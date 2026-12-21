<?php
declare(strict_types=1);

ini_set('display_errors', '0');
date_default_timezone_set('America/Sao_Paulo');

function config(): array
{
    static $config = null;
    return $config ??= require __DIR__ . '/config.php';
}

function respond(array $body, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fail(string $message, int $status = 400): never
{
    respond(['error' => $message], $status);
}

set_exception_handler(function (Throwable $e): void {
    error_log('DARTE: ' . $e->getMessage());
    fail('Erro interno no servidor.', 500);
});

/** Pasta dos dados, de preferência fora da área pública. */
function data_dir(): string
{
    static $dir = null;
    if ($dir !== null) {
        return $dir;
    }
    $preferred = config()['data_dir'] ?: dirname(__DIR__, 2) . '/darte-data';
    foreach ([$preferred, __DIR__ . '/_data'] as $candidate) {
        if ((is_dir($candidate) || @mkdir($candidate, 0750, true)) && is_writable($candidate)) {
            // Proteção extra caso a pasta acabe dentro da área pública.
            if (!is_file("$candidate/.htaccess")) {
                @file_put_contents("$candidate/.htaccess", "Require all denied\n");
            }
            return $dir = $candidate;
        }
    }
    throw new RuntimeException('Nenhuma pasta de dados com permissão de escrita.');
}

function read_json(string $file, array $default): array
{
    if (!is_file($file)) {
        return $default;
    }
    $data = json_decode((string) file_get_contents($file), true);
    // Arquivo corrompido nunca é tratado como vazio, para não sobrescrever dados.
    if (!is_array($data)) {
        throw new RuntimeException("JSON inválido: $file");
    }
    return $data;
}

function load(string $name, array $default = []): array
{
    return read_json(data_dir() . "/$name.json", $default);
}

/** Lê, altera e grava um arquivo de dados com trava exclusiva. */
function update(string $name, callable $change, array $default = []): mixed
{
    $lock = fopen(data_dir() . "/$name.lock", 'c');
    if (!$lock || !flock($lock, LOCK_EX)) {
        throw new RuntimeException("Não foi possível travar $name.");
    }
    try {
        $data = load($name, $default);
        $result = $change($data);
        $file = data_dir() . "/$name.json";
        $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR);
        if (file_put_contents("$file.tmp", $json) === false || !rename("$file.tmp", $file)) {
            throw new RuntimeException("Falha ao gravar $name.");
        }
        return $result;
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}

function seed(): array
{
    return read_json(__DIR__ . '/seed.json', ['services' => [], 'projects' => []]);
}

function content(): array
{
    return load('content', seed());
}

function input(): array
{
    if (!str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')) {
        fail('Formato inválido.', 415);
    }
    $raw = (string) file_get_contents('php://input', false, null, 0, 100_000);
    $data = json_decode($raw, true);
    return is_array($data) ? $data : fail('Dados inválidos.');
}

function text(array $data, string $key, int $max, bool $required = true): string
{
    $value = $data[$key] ?? '';
    $value = is_string($value) ? trim($value) : '';
    if ($required && $value === '') {
        fail("Preencha o campo obrigatório: $key.");
    }
    if (mb_strlen($value) > $max) {
        fail("Campo muito longo: $key.");
    }
    return $value;
}

/** Limita tentativas por IP dentro de uma janela de tempo. */
function throttle(string $action, int $max, int $seconds): void
{
    $key = $action . ':' . hash('sha256', $_SERVER['REMOTE_ADDR'] ?? '');
    $allowed = update('throttle', function (array &$data) use ($key, $max, $seconds): bool {
        $now = time();
        foreach ($data as $k => $entry) {
            if ($entry['until'] < $now) {
                unset($data[$k]);
            }
        }
        $data[$key] ??= ['count' => 0, 'until' => $now + $seconds];
        return ++$data[$key]['count'] <= $max;
    });
    if (!$allowed) {
        fail('Muitas tentativas. Aguarde alguns minutos.', 429);
    }
}
