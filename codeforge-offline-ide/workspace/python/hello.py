# Python 3 — Offline Desktop Ready
import sys, math

print(f"नमस्ते दुनिया! Hello from Python {sys.version.split()[0]} (Offline)")
print("-" * 54)

a, b = 0, 1
fib = []
for _ in range(10):
    fib.append(a)
    a, b = b, a + b

print("Fibonacci (10):", fib)
print(f"sqrt(256) = {math.sqrt(256):.1f} | pi = {math.pi:.6f}")
