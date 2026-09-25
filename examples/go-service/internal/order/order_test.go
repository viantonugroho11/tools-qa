package order

import "testing"

func TestValidate(t *testing.T) {
	cases := []struct {
		name    string
		pid     string
		amount  int64
		wantErr error
	}{
		{"happy", "P-1", 10000, nil},
		{"empty product", "", 1, ErrProductRequired},
		{"zero amount", "P-1", 0, ErrInvalidAmount},
		{"negative amount", "P-1", -1, ErrInvalidAmount},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			got := Validate(c.pid, c.amount)
			if got != c.wantErr {
				t.Fatalf("want %v got %v", c.wantErr, got)
			}
		})
	}
}
