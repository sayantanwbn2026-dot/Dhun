-- Side B pieces now hold many layers, so their recipe is longer than one beat was.
alter table public.beats drop constraint if exists beats_recipe_check;
alter table public.beats add constraint beats_recipe_check check (char_length(recipe) between 24 and 32000 and recipe ~ '^[A-Za-z0-9_-]+$');
