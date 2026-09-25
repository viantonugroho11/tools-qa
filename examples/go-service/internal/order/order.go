package order

import (
	"errors"
	"time"
)

var ErrInvalidAmount = errors.New("amount_must_be_positive")
var ErrProductRequired = errors.New("product_id_required")

type Order struct {
	ID        string    `json:"id"`
	ProductID string    `json:"product_id"`
	Amount    int64     `json:"amount"`
	Status    string    `json:"status"`
	CreatedAt time.Time `json:"created_at"`
}

func Validate(productID string, amount int64) error {
	if productID == "" {
		return ErrProductRequired
	}
	if amount <= 0 {
		return ErrInvalidAmount
	}
	return nil
}
