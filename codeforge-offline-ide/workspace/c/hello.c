// C (GCC) — Compiled & Run Offline
#include <stdio.h>
#include <math.h>

int is_prime(int n) {
    if (n < 2) return 0;
    for (int i = 2; i * i <= n; i++) {
        if (n % i == 0) return 0;
    }
    return 1;
}

int main(void) {
    printf("Hello from C (GCC Offline Compiler)!\n");
    printf("Primes up to 40: ");
    for (int i = 2; i <= 40; i++) {
        if (is_prime(i)) printf("%d ", i);
    }
    printf("\nsqrt(225) = %.2f\n", sqrt(225.0));
    return 0;
}
