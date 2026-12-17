// Command sample exercises the Go build and release actions.
package main

import "fmt"

func main() {
	fmt.Println(Sum(2, 3))
}

// Sum returns the sum of two integers.
func Sum(left, right int) int {
	return left + right
}
