<?php
declare(strict_types=1);
require __DIR__ . '/lib.php';

session_name('darte_admin');
session_set_cookie_params([
    'path' => '/',
    'httponly' => true,
    'samesite' => 'Strict',
    'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
]);
ini_set('session.use_strict_mode', '1');
session_start();

const UPLOAD_PATTERN = '#^/(media|uploads)/[A-Za-z0-9_-]+\.(webp|jpg|png)$#';

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];
$user = load('admin');

function authed(array $user): bool
{
    // "version" muda na troca de senha e derruba as outras sessões.
    return $user && ($_SESSION['version'] ?? null) === $user['version'];
}

function start_login(array $user): never
{
    session_regenerate_id(true);
    $_SESSION['version'] = $user['version'];
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
    respond(['ok' => true]);
}

function new_password(array $data, string $key): string
{
    $password = (string) ($data[$key] ?? '');
    if (strlen($password) < 8 || strlen($password) > 72) {
        fail('A senha deve ter de 8 a 72 caracteres.');
    }
    return password_hash($password, PASSWORD_DEFAULT);
}

function image_path(mixed $path): string
{
    if (!is_string($path) || !preg_match(UPLOAD_PATTERN, $path) || !is_file(dirname(__DIR__) . $path)) {
        fail('Imagem inválida.');
    }
    return $path;
}

function images_of(array $content): array
{
    $all = [];
    foreach ($content['projects'] as $project) {
        array_push($all, $project['cover'], ...$project['gallery']);
    }
    return $all;
}

/** Altera o conteúdo do site e apaga os envios que deixaram de ser usados. */
function change_content(callable $change): void
{
    $removed = update('content', function (array &$content) use ($change): array {
        $before = images_of($content);
        $change($content);
        return array_diff($before, images_of($content));
    }, seed());

    foreach ($removed as $path) {
        if (str_starts_with($path, '/uploads/')) {
            @unlink(dirname(__DIR__) . $path);
        }
    }
}

if ($action === 'status') {
    $ok = authed($user);
    respond([
        'needsSetup' => !$user,
        'authed' => $ok,
        'csrf' => $ok ? $_SESSION['csrf'] : null,
        'name' => $ok ? $user['name'] : null,
    ]);
}

if ($action === 'setup' && $method === 'POST') {
    $data = input();
    throttle('setup', 10, 900);
    if ($user) {
        fail('O painel já foi configurado.', 409);
    }
    $code = is_file(__DIR__ . '/setup-code.php') ? (string) require __DIR__ . '/setup-code.php' : '';
    if ($code === '' || !hash_equals($code, strtoupper(text($data, 'code', 40)))) {
        fail('Código de instalação incorreto.', 403);
    }
    $email = strtolower(text($data, 'email', 150));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        fail('E-mail inválido.');
    }
    $new = ['name' => text($data, 'name', 60), 'email' => $email, 'hash' => new_password($data, 'password'), 'version' => 1];
    update('admin', function (array &$admin) use ($new): void {
        if ($admin) {
            fail('O painel já foi configurado.', 409);
        }
        $admin = $new;
    });
    start_login($new);
}

if ($action === 'login' && $method === 'POST') {
    $data = input();
    throttle('login', 8, 900);
    $email = strtolower(text($data, 'email', 150));
    $passwordOk = password_verify((string) ($data['password'] ?? ''), $user['hash'] ?? '');
    if (!$user || !$passwordOk || $email !== $user['email']) {
        fail('E-mail ou senha incorretos.', 401);
    }
    start_login($user);
}

// Daqui em diante, somente com sessão válida.
if (!authed($user)) {
    fail('Sessão expirada. Entre novamente.', 401);
}

if ($method === 'GET' && $action === 'data') {
    respond(content() + ['messages' => load('messages')]);
}

if ($method === 'GET' && $action === 'export') {
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="mensagens-darte.csv"');
    $out = fopen('php://output', 'w');
    fwrite($out, "\xEF\xBB\xBF");
    $row = function (array $cells) use ($out): void {
        // Impede que o Excel interprete o texto do visitante como fórmula.
        $safe = array_map(fn ($c) => preg_match('/^[=+\-@\t\r]/', $c) ? "'$c" : $c, $cells);
        fputcsv($out, $safe, ';', '"', '');
    };
    $row(['Data', 'Nome', 'E-mail', 'Telefone', 'Mensagem', 'Status']);
    $labels = ['new' => 'Nova', 'read' => 'Lida', 'done' => 'Respondida'];
    foreach (load('messages') as $m) {
        $row([date('d/m/Y H:i', strtotime($m['createdAt'])), $m['name'], $m['email'], $m['phone'], $m['message'], $labels[$m['status']]]);
    }
    exit;
}

if ($method !== 'POST') {
    fail('Método não permitido.', 405);
}
if (!hash_equals($_SESSION['csrf'], $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '')) {
    fail('Sessão inválida. Recarregue a página.', 403);
}

if ($action === 'upload') {
    $file = $_FILES['file'] ?? null;
    if (!$file || $file['error'] !== UPLOAD_ERR_OK || $file['size'] > 10 * 1024 * 1024) {
        fail('Não foi possível receber a foto (máximo de 10 MB).');
    }
    $info = @getimagesize($file['tmp_name']);
    if (!$info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true)) {
        fail('Envie uma foto JPG, PNG ou WEBP.');
    }
    if ($info[0] * $info[1] > 40_000_000) {
        fail('Foto grande demais.');
    }
    // Recriar a imagem descarta qualquer conteúdo estranho dentro do arquivo.
    $image = @imagecreatefromstring((string) file_get_contents($file['tmp_name']));
    if (!$image) {
        fail('Arquivo de imagem corrompido.');
    }
    if (imagesx($image) > 1920) {
        $image = imagescale($image, 1920);
    }
    imagepalettetotruecolor($image);
    imagesavealpha($image, true);
    $webp = function_exists('imagewebp');
    $name = bin2hex(random_bytes(12)) . ($webp ? '.webp' : '.jpg');
    $target = dirname(__DIR__) . "/uploads/$name";
    $saved = $webp ? imagewebp($image, $target, 82) : imagejpeg($image, $target, 85);
    if (!$saved) {
        fail('Falha ao salvar a foto no servidor.', 500);
    }
    respond(['path' => "/uploads/$name"]);
}

$data = input();

switch ($action) {
    case 'logout':
        $_SESSION = [];
        session_destroy();
        break;

    case 'service':
        $includes = array_values(array_filter(array_map(
            fn ($i) => is_string($i) ? mb_substr(trim($i), 0, 200) : '',
            array_slice((array) ($data['includes'] ?? []), 0, 20)
        )));
        $fields = [
            'title' => text($data, 'title', 80),
            'description' => text($data, 'description', 300),
            'detail' => text($data, 'detail', 800),
            'includes' => $includes,
            'active' => !empty($data['active']),
        ];
        change_content(function (array &$content) use ($data, $fields): void {
            foreach ($content['services'] as &$service) {
                if ($service['id'] === ($data['id'] ?? null)) {
                    $service = array_merge($service, $fields);
                    return;
                }
            }
            fail('Serviço não encontrado.', 404);
        });
        break;

    case 'project':
        $id = text($data, 'id', 60, false);
        $project = [
            'id' => $id ?: 'p-' . bin2hex(random_bytes(6)),
            'title' => text($data, 'title', 80),
            'subtitle' => text($data, 'subtitle', 120, false),
            'cover' => image_path($data['cover'] ?? null),
            'gallery' => array_map('image_path', array_values(array_slice((array) ($data['gallery'] ?? []), 0, 30))),
        ];
        change_content(function (array &$content) use ($id, $project): void {
            if ($id === '') {
                $content['projects'][] = $project;
                return;
            }
            foreach ($content['projects'] as &$existing) {
                if ($existing['id'] === $id) {
                    $existing = $project;
                    return;
                }
            }
            fail('Projeto não encontrado.', 404);
        });
        break;

    case 'projectDelete':
        change_content(function (array &$content) use ($data): void {
            $content['projects'] = array_values(array_filter($content['projects'], fn ($p) => $p['id'] !== ($data['id'] ?? null)));
        });
        break;

    case 'message':
        $status = $data['status'] ?? '';
        if (!in_array($status, ['new', 'read', 'done'], true)) {
            fail('Status inválido.');
        }
        update('messages', function (array &$all) use ($data, $status): void {
            foreach ($all as &$message) {
                if ($message['id'] === ($data['id'] ?? null)) {
                    $message['status'] = $status;
                }
            }
        });
        break;

    case 'messageDelete':
        update('messages', function (array &$all) use ($data): void {
            $all = array_values(array_filter($all, fn ($m) => $m['id'] !== ($data['id'] ?? null)));
        });
        break;

    case 'password':
        throttle('password', 8, 900);
        if (!password_verify((string) ($data['current'] ?? ''), $user['hash'])) {
            fail('Senha atual incorreta.', 403);
        }
        $hash = new_password($data, 'password');
        $version = update('admin', function (array &$admin) use ($hash): int {
            $admin['hash'] = $hash;
            return ++$admin['version'];
        });
        session_regenerate_id(true);
        $_SESSION['version'] = $version;
        break;

    default:
        fail('Ação desconhecida.', 404);
}
respond(['ok' => true]);
