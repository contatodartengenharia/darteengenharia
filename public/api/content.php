<?php
declare(strict_types=1);
require __DIR__ . '/lib.php';

$content = content();
$content['services'] = array_values(array_filter($content['services'], fn ($s) => $s['active']));
respond($content);
