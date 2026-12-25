<?php
// PHP 8 — Offline Execution
echo "Hello from PHP " . PHP_VERSION . " (Offline)!\n";
$langs = ["Python", "Java", "C", "C++", "JavaScript", "PHP", "Ruby"];
foreach ($langs as $i => $l) {
    echo ($i + 1) . ". $l\n";
}
echo "Squares: " . implode(", ", array_map(fn($x) => $x * $x, range(1, 6))) . "\n";
?>
