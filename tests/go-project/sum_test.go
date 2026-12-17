package main

import "testing"

func TestSum(t *testing.T) {
	t.Parallel()
	for _, test := range []struct {
		name        string
		left, right int
		want        int
	}{
		{"positive", 2, 3, 5},
		{"negative", -2, 1, -1},
	} {
		t.Run(test.name, func(t *testing.T) {
			t.Parallel()
			if got := Sum(test.left, test.right); got != test.want {
				t.Errorf("Sum(%d, %d) = %d; want %d", test.left, test.right, got, test.want)
			}
		})
	}
}
