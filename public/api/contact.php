<?php
declare(strict_types=1);
require __DIR__ . '/lib.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    fail('Método não permitido.', 405);
}
$data = input();

// Campo invisível: só robôs preenchem.
if (!empty($data['_gotcha'])) {
    respond(['ok' => true]);
}
throttle('contact', 5, 3600);

$message = [
    'id' => bin2hex(random_bytes(8)),
    'name' => text($data, 'name', 100),
    'email' => text($data, 'email', 150),
    'phone' => text($data, 'phone', 30, false),
    'message' => text($data, 'message', 3000),
    'status' => 'new',
    'createdAt' => date('c'),
];
if (!filter_var($message['email'], FILTER_VALIDATE_EMAIL)) {
    fail('E-mail inválido.');
}

update('messages', function (array &$all) use ($message): void {
    array_unshift($all, $message);
});

$config = config();
if ($config['notify_email'] !== '') {
    $body = "Nome: {$message['name']}\nE-mail: {$message['email']}\nTelefone: {$message['phone']}\n\n{$message['message']}\n";
    @mail(
        $config['notify_email'],
        '=?UTF-8?B?' . base64_encode('Nova mensagem pelo site') . '?=',
        $body,
        [
            'From' => $config['from_email'],
            'Reply-To' => $message['email'],
            'Content-Type' => 'text/plain; charset=UTF-8',
        ]
    );
}
respond(['ok' => true]);
