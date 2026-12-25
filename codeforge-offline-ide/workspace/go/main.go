// Go — Compiled & Run Offline
package main

import (
	"fmt"
	"runtime"
)

func main() {
	fmt.Printf("Hello from Go %s (Offline)!\n", runtime.Version())
	sum := 0
	for i := 1; i <= 50; i++ {
		sum += i
	}
	fmt.Printf("Sum of 1..50 = %d\n", sum)
}
