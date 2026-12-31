/*
  Values a sentence can fill in by itself, written in curly brackets, and what the
  editor calls each one. A field that knows more of them names those in its `fill`.
*/
export const VALUE_NAMES: Record<string, string> = {
  brand: "Shop name", plan: "Plan picked, such as 12 months", plan_word: "Plan picked, such as 12-month", price: "Its price", monthly: "Its price a month",
  price_1: "Price of 1 month", price_3: "Price of 3 months", price_12: "Price of 12 months", monthly_12: "12 months, price a month",
  country: "Visitor's country", the_country: "Visitor's country, inside a sentence", home: "Spotify's price there", saved: "Saving", percent: "Saving in percent",
  india: "Spotify's price in India", india_usd: "The same in dollars", checked: "Date prices were checked",
  tier: "Spotify's name for the plan", delivery: "How fast it arrives", support: "Where buyers write to", reply: "How fast you answer", legal: "Business name", ways: "Ways to pay, such as card or crypto",
  // Only some sections know these.
  usd: "Price in dollars", here: "Price in the visitor's money", when: "How long in", left: "Months left", all: "All the months", date: "The date", day: "Day number", days: "Number of days", n: "Month number", months: "Number of months", saving: "Amount saved",
  home_month: "One month at home", here_month: "One month here, in their money", keep: "What they keep every month", india_here: "Price in India, in their money",
  years: "How many years, as a number", years_word: "How many years, as a word", years_cost: "What those years cost here", year_price: "One year here",
  home_year: "One year at home", home_usd: "One year at home, in dollars", spare: "What is left over", year: "Which year it is", email: "Their email address",
};
/** The ones every section knows. */
export const VALUES = Object.keys(VALUE_NAMES).slice(0, Object.keys(VALUE_NAMES).indexOf("usd"));
