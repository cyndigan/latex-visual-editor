## Example commit

fix: prevent duplicate order creation on double-click

`src/components/CheckoutButton.tsx`: disable submit button while request is pending
`src/api/orders.ts`: pass idempotency key in POST /orders header
`src/api/orders.test.ts`: add test covering repeated submit clicks