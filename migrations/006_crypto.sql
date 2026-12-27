-- How a crypto order is being paid, as JSON: the coin, the exact amount, the address, how long the amount holds, and what has arrived.
-- Empty for a card or a phone wallet.
alter table orders add column crypto text;
