/* Master Coding Offline IDE — Exact language catalog, colors, stripes & starter templates */

window.MC_LANGS = {
  c: {
    name: 'C Language',
    short: 'C',
    badge: 'C',
    color: '#2b7de9',
    stripe: '#2b7de9',
    ext: '.c',
    defaultFile: 'Untitled3.c',
    comment: '//',
    template: `#include <stdio.h>
enum day
{
SUN, MON, TUE, WED, THU, FRI, SAT
};
int main()
{
    enum day today;
    today = THU;
    printf("Today day number is: %d\\n", today);
    return 0;
}
`
  },
  cpp: {
    name: 'C++ Language',
    short: 'C++',
    badge: 'C++',
    color: '#1e67c6',
    stripe: '#f05a5a',
    ext: '.cpp',
    defaultFile: 'main.cpp',
    comment: '//',
    template: `#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

int main()
{
    vector<int> nums = {42, 7, 19, 3, 28, 15};
    sort(nums.begin(), nums.end());
    cout << "Hello from C++20 (Offline G++)!" << endl;
    cout << "Sorted: ";
    for (int n : nums) cout << n << " ";
    cout << endl;
    return 0;
}
`
  },
  python: {
    name: 'Python Language',
    short: 'Python',
    badge: 'Py',
    color: '#3572a5',
    stripe: '#f0c948',
    ext: '.py',
    defaultFile: 'main.py',
    comment: '#',
    template: `# Python 3 — Fully Offline
import sys

print(f"Namaste! Python {sys.version.split()[0]} running offline.")
a, b = 0, 1
fib = []
for _ in range(10):
    fib.append(a)
    a, b = b, a + b
print("Fibonacci (10):", fib)
`
  },
  java: {
    name: 'Java Language',
    short: 'Java',
    badge: 'Jv',
    color: '#e08b3e',
    stripe: '#9b6be8',
    ext: '.java',
    defaultFile: 'Main.java',
    comment: '//',
    template: `// Java (OpenJDK) — Fully Offline
import java.util.Arrays;

public class Main {
    public static void main(String[] args) {
        System.out.println("Hello from Java " + System.getProperty("java.version") + " (Offline)!");
        int[] nums = {10, 20, 30, 40, 50};
        int sum = Arrays.stream(nums).sum();
        System.out.println("Array: " + Arrays.toString(nums));
        System.out.println("Sum = " + sum);
    }
}
`
  },
  javascript: {
    name: 'JavaScript',
    short: 'JS',
    badge: 'JS',
    color: '#f0db4f',
    stripe: '#f0db4f',
    ext: '.js',
    defaultFile: 'app.js',
    comment: '//',
    template: `// JavaScript (Node.js) — Fully Offline
console.log("Hello from Node.js", process.version, "(Offline)!");
const arr = [12, 5, 29, 8, 41, 17];
const sum = arr.reduce((a, b) => a + b, 0);
console.log("Sum:", sum, "| Average:", (sum / arr.length).toFixed(2));
`
  },
  html: {
    name: 'HTML Language',
    short: 'HTML',
    badge: 'H5',
    color: '#e36d45',
    stripe: '#e36d45',
    ext: '.html',
    defaultFile: 'index.html',
    comment: '<!--',
    template: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Master Coding HTML Preview</title>
  <style>
    body {
      margin: 0; min-height: 100vh; display: grid; place-items: center;
      font-family: system-ui, sans-serif; background: #eef4fc; color: #1a2b44;
    }
    .card {
      background: #fff; padding: 28px 34px; border-radius: 16px;
      box-shadow: 0 12px 32px rgba(26,71,138,0.14); text-align: center;
    }
    h1 { color: #1f5fc2; margin: 0 0 8px; }
    .count { font-size: 3rem; font-weight: 800; color: #1f8a4c; margin: 14px 0; }
    button {
      padding: 10px 18px; border: 0; border-radius: 8px; margin: 0 4px;
      font-weight: 700; cursor: pointer; background: #2d73d2; color: #fff;
    }
    button.reset { background: #dc3545; }
  </style>
</head>
<body>
  <div class="card">
    <h1>HTML + CSS + JS Offline</h1>
    <p>Live preview inside Master Coding</p>
    <div class="count" id="num">0</div>
    <button onclick="chg(-1)">− 1</button>
    <button class="reset" onclick="rst()">Reset</button>
    <button onclick="chg(1)">+ 1</button>
  </div>
  <script>
    let n = 0;
    const el = document.getElementById('num');
    function chg(d) { n += d; el.textContent = n; }
    function rst() { n = 0; el.textContent = n; }
  </script>
</body>
</html>
`
  },
  csharp: {
    name: 'C# Language',
    short: 'C#',
    badge: 'C#',
    color: '#7d4bc9',
    stripe: '#8c5ce0',
    ext: '.cs',
    defaultFile: 'Program.cs',
    comment: '//',
    template: `// C# (.NET 10) — Fully Offline
using System;

class Program
{
    static void Main()
    {
        Console.WriteLine("Hello from C# (.NET Offline)!");
        int sum = 0;
        for (int i = 1; i <= 10; i++) sum += i;
        Console.WriteLine($"Sum of 1..10 = {sum}");
    }
}
`
  },
  go: {
    name: 'Go Language',
    short: 'Go',
    badge: 'Go',
    color: '#19b5cc',
    stripe: '#2cc58e',
    ext: '.go',
    defaultFile: 'main.go',
    comment: '//',
    template: `// Go — Fully Offline
package main

import (
	"fmt"
	"runtime"
)

func main() {
	fmt.Printf("Hello from Go %s (Offline)!\\n", runtime.Version())
	sum := 0
	for i := 1; i <= 50; i++ {
		sum += i
	}
	fmt.Printf("Sum of 1..50 = %d\\n", sum)
}
`
  },
  rust: {
    name: 'Rust Language',
    short: 'Rust',
    badge: 'Rs',
    color: '#c7533b',
    stripe: '#8c5ce0',
    ext: '.rs',
    defaultFile: 'main.rs',
    comment: '//',
    template: `// Rust — Fully Offline
fn main() {
    println!("Hello from Rust (Offline rustc)!");
    let sum: i32 = (1..=10).sum();
    let sq: Vec<i32> = (1..=6).map(|n| n * n).collect();
    println!("Sum 1..=10 = {} | Squares = {:?}", sum, sq);
}
`
  },
  php: {
    name: 'PHP Language',
    short: 'PHP',
    badge: 'php',
    color: '#6c7eb7',
    stripe: '#3f87e8',
    ext: '.php',
    defaultFile: 'index.php',
    comment: '//',
    template: `<?php
// PHP 8 — Fully Offline
echo "Hello from PHP " . PHP_VERSION . " (Offline)!\\n";
$langs = ["C", "C++", "Python", "Java", "JavaScript", "PHP", "Ruby"];
foreach ($langs as $i => $l) {
    echo ($i + 1) . ". $l\\n";
}
?>
`
  },
  ruby: {
    name: 'Ruby Language',
    short: 'Ruby',
    badge: 'Rb',
    color: '#cc342d',
    stripe: '#e36d45',
    ext: '.rb',
    defaultFile: 'app.rb',
    comment: '#',
    template: `# Ruby — Fully Offline
puts "Hello from Ruby #{RUBY_VERSION} (Offline)!"
squares = (1..6).map { |n| n * n }
puts "Squares: #{squares.join(', ')}"
`
  },
  kotlin: {
    name: 'Kotlin Language',
    short: 'Kotlin',
    badge: 'Kt',
    color: '#8b5cf6',
    stripe: '#ec4899',
    ext: '.kt',
    defaultFile: 'Main.kt',
    comment: '//',
    template: `// Kotlin
fun main() {
    println("Hello from Kotlin!")
    val nums = (1..10).toList()
    println("Sum = \${nums.sum()}")
}
`
  },
  typescript: {
    name: 'TypeScript',
    short: 'TS',
    badge: 'TS',
    color: '#3178c6',
    stripe: '#39b980',
    ext: '.ts',
    defaultFile: 'script.ts',
    comment: '//',
    template: `// TypeScript — Offline via Node 22+
interface Info { title: string; offline: boolean; }
const app: Info = { title: "Master Coding", offline: true };
console.log(\`\${app.title} (offline: \${app.offline})\`);
`
  },
  bash: {
    name: 'Bash Language',
    short: 'Bash',
    badge: '>_',
    color: '#2e9e4f',
    stripe: '#39b980',
    ext: '.sh',
    defaultFile: 'script.sh',
    comment: '#',
    template: `#!/usr/bin/env bash
echo "Hello from Bash $BASH_VERSION (Offline)!"
echo "Directory: $(pwd)"
ls -1
`
  },
  matlab: {
    name: 'MATLAB / Octave',
    short: 'MATLAB',
    badge: 'M',
    color: '#d96b27',
    stripe: '#2b86d9',
    ext: '.m',
    defaultFile: 'demo.m',
    comment: '%',
    template: `% MATLAB / Octave Script
x = 1:5;
disp('Squares:');
disp(x.^2);
fprintf('Sum = %d\\n', sum(x));
`
  },
  dart: {
    name: 'Dart Language',
    short: 'Dart',
    badge: 'Dt',
    color: '#0175c2',
    stripe: '#29b6f6',
    ext: '.dart',
    defaultFile: 'main.dart',
    comment: '//',
    template: `// Dart 3 — Fully Offline
void main() {
  print('Hello from Dart (Offline)!');
  final nums = [1, 2, 3, 4, 5];
  final sum = nums.reduce((a, b) => a + b);
  print('Sum of $nums = $sum');
}
`
  },
  css: {
    name: 'CSS Language',
    short: 'CSS',
    badge: 'CSS',
    color: '#2b8ce3',
    stripe: '#2b8ce3',
    ext: '.css',
    defaultFile: 'style.css',
    comment: '/*',
    template: `/* Offline Stylesheet */
body {
  font-family: system-ui, sans-serif;
  background: #eef4fc;
  color: #1e293b;
}
h1 { color: #2d73d2; }
`
  },
  sql: {
    name: 'SQL (SQLite 3)',
    short: 'SQL',
    badge: 'SQL',
    color: '#2ca58d',
    stripe: '#2ca58d',
    ext: '.sql',
    defaultFile: 'query.sql',
    comment: '--',
    template: `CREATE TABLE langs (id INTEGER PRIMARY KEY, name TEXT, mode TEXT);
INSERT INTO langs (name, mode) VALUES
  ('C', 'Offline GCC'),
  ('C++', 'Offline G++'),
  ('Python', 'Offline Python3'),
  ('Java', 'Offline OpenJDK');
SELECT * FROM langs;
`
  },
  perl: {
    name: 'Perl Language',
    short: 'Perl',
    badge: 'Pl',
    color: '#508aa8',
    stripe: '#508aa8',
    ext: '.pl',
    defaultFile: 'script.pl',
    comment: '#',
    template: `#!/usr/bin/env perl
print "Hello from Perl $^V (Offline)!\\n";
`
  },
  json: {
    name: 'JSON',
    short: 'JSON',
    badge: '{}',
    color: '#b78b1e',
    stripe: '#d4a638',
    ext: '.json',
    defaultFile: 'data.json',
    comment: '',
    template: `{\n  "ide": "Master Coding",\n  "offline": true,\n  "languages": ["C", "C++", "Python", "Java", "JS", "HTML", "C#", "Go", "Rust", "PHP", "Ruby", "TS", "Bash", "Dart"]\n}\n`
  },
  markdown: {
    name: 'Markdown',
    short: 'MD',
    badge: 'MD',
    color: '#64748b',
    stripe: '#64748b',
    ext: '.md',
    defaultFile: 'README.md',
    comment: '<!--',
    template: `# Master Coding Offline IDE\n\nCompile and run **C, C++, Python, Java, JavaScript, HTML, C#, Go, Rust, PHP, Ruby, TypeScript, Bash, Dart, SQL, Perl, JSON, and Markdown** completely **offline**!\n`
  },
  plaintext: {
    name: 'Plain Text',
    short: 'TXT',
    badge: 'TXT',
    color: '#64748b',
    stripe: '#64748b',
    ext: '.txt',
    defaultFile: 'notes.txt',
    comment: '',
    template: ''
  }
};

window.MC_LANG_ORDER = [
  'c', 'cpp', 'python', 'java', 'javascript', 'html', 'csharp', 'go',
  'rust', 'php', 'ruby', 'kotlin', 'typescript', 'bash', 'matlab',
  'dart', 'css', 'sql', 'perl', 'json', 'markdown'
];

window.MC_I18N = {
  en: {
    compileLog: 'Compile Log',
    compiler: 'Compiler',
    resources: 'Resources',
    debug: 'Debug',
    input: 'Input (stdin)',
    findResults: 'Find Results',
    preview: 'Preview',
    wrongWord: 'Wrong word',
    correctWord: 'Correct word',
    whatIsWrong: 'What is wrong',
    newBtn: 'New',
    openBtn: 'Open',
    saveBtn: 'Save',
    closeBtn: 'Close',
    offline: 'Offline',
  },
  hi: {
    compileLog: 'कंपाइल लॉग',
    compiler: 'कंपाइलर एरर',
    resources: 'फ़ाइलें / रिसोर्स',
    debug: 'डीबग',
    input: 'इनपुट (stdin)',
    findResults: 'खोज परिणाम',
    preview: 'प्रीव्यू',
    wrongWord: 'गलत शब्द',
    correctWord: 'सही शब्द',
    whatIsWrong: 'क्या गलती है',
    newBtn: 'नई',
    openBtn: 'खोलें',
    saveBtn: 'सेव',
    closeBtn: 'बंद',
    offline: 'ऑफ़लाइन',
  }
};
