-- Fase 6: household expenses.
--
-- Tables: expense_categories (name, emoji, color, order), expenses (day,
-- amount in cents, optional category, optional "who paid", note) and
-- expense_budgets (monthly budget of a category, valid from a month on).
--
-- Same security model as the previous migrations (see docs/DECISIONI.md):
-- * every table has its own household_id and RLS: members of the household only;
-- * explicit GRANTs, column by column for writes; anon gets nothing;
-- * composite foreign keys (x_id, household_id) keep rows of two households apart;
-- * created_by is not granted: the default fills it.
--
-- "Who paid" must be a member of the same household. When that person leaves
-- the household (or the account is deleted) the expenses stay and "who paid"
-- becomes empty: leaving is never blocked and no expense is deleted.

-- A target for the "who paid" foreign key: (user_id, household_id) is already
-- unique because user_id is (one household per person), but a foreign key
-- needs a constraint on exactly these columns
alter table public.household_members
  add constraint household_members_user_household unique (user_id, household_id);

-- ---------------------------------------------------------------------------
-- Categories of the expenses (one set per household)
-- ---------------------------------------------------------------------------

create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null
    check (char_length(name) between 1 and 40 and name = btrim(name)),
  -- One emoji (checked by the app); here only a size limit
  icon text not null
    check (char_length(icon) between 1 and 16 and icon = btrim(icon)),
  color text not null check (color ~ '^#[0-9a-f]{6}$'),
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  constraint expense_categories_id_household unique (id, household_id)
);

create unique index expense_categories_name_per_household
  on public.expense_categories (household_id, lower(name));

-- ---------------------------------------------------------------------------
-- Expenses
-- ---------------------------------------------------------------------------

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  -- A day, not a moment: months and totals never depend on a time zone
  spent_on date not null
    check (spent_on between date '2000-01-01' and date '2100-12-31'),
  -- Whole cents (no rounding errors): from 0,01 € to 1.000.000 €
  amount_cents integer not null check (amount_cents between 1 and 100000000),
  category_id uuid,
  paid_by uuid,
  note text check (note is null or (char_length(note) between 1 and 500 and note = btrim(note))),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  constraint expenses_id_household unique (id, household_id),
  -- Deleting a category keeps its expenses, in "Senza categoria"
  constraint expenses_category_same_household foreign key (category_id, household_id)
    references public.expense_categories (id, household_id) on delete set null (category_id),
  -- Only a member of the same household; leaving the household empties it
  constraint expenses_paid_by_member foreign key (paid_by, household_id)
    references public.household_members (user_id, household_id) on delete set null (paid_by)
);

create index expenses_household_day_idx on public.expenses (household_id, spent_on);
create index expenses_category_idx on public.expenses (category_id, household_id);
create index expenses_paid_by_idx on public.expenses (paid_by, household_id);

-- ---------------------------------------------------------------------------
-- Monthly budgets: the budget of a month is the row with the latest
-- valid_from not after that month. A row without amount means "no budget
-- from this month on". Changing a budget adds (or updates) the row of the
-- current month: past months keep the budget they had.
-- ---------------------------------------------------------------------------

create table public.expense_budgets (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  category_id uuid not null,
  -- First day of the month the amount is valid from
  valid_from date not null
    check (extract(day from valid_from) = 1
      and valid_from between date '2000-01-01' and date '2100-12-01'),
  amount_cents integer check (amount_cents is null or amount_cents between 1 and 100000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  constraint expense_budgets_one_per_month unique (category_id, valid_from),
  constraint expense_budgets_category_same_household foreign key (category_id, household_id)
    references public.expense_categories (id, household_id) on delete cascade
);

create index expense_budgets_category_idx on public.expense_budgets (category_id, household_id);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create trigger expense_categories_set_updated_at before update on public.expense_categories
  for each row execute function private.set_updated_at();
create trigger expenses_set_updated_at before update on public.expenses
  for each row execute function private.set_updated_at();
create trigger expense_budgets_set_updated_at before update on public.expense_budgets
  for each row execute function private.set_updated_at();

-- Starting categories for a household: ordinary rows, editable and deletable,
-- without a budget
create function private.seed_expense_categories(p_household_id uuid)
returns void
language sql
set search_path = ''
as $$
  insert into public.expense_categories (household_id, name, icon, color, position, created_by)
  values
    (p_household_id, 'Alimentari', '🛒', '#16a34a', 0, null),
    (p_household_id, 'Casa',       '🏠', '#0d9488', 1, null),
    (p_household_id, 'Bollette',   '💡', '#d97706', 2, null),
    (p_household_id, 'Auto',       '🚗', '#2563eb', 3, null),
    (p_household_id, 'Salute',     '💊', '#dc2626', 4, null),
    (p_household_id, 'Svago',      '🎉', '#9333ea', 5, null),
    (p_household_id, 'Altro',      '📦', '#57534e', 6, null)
  on conflict do nothing;
$$;

create function private.households_seed_expense_categories()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform private.seed_expense_categories(new.id);
  return new;
end;
$$;

create trigger households_seed_expense_categories
  after insert on public.households
  for each row execute function private.households_seed_expense_categories();

-- Households that already exist (casa-prod has one)
select private.seed_expense_categories(h.id) from public.households h;

revoke all on function
  private.seed_expense_categories(uuid),
  private.households_seed_expense_categories()
from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Table permissions (GRANT) and row rules (RLS)
-- ---------------------------------------------------------------------------

revoke all on table
  public.expense_categories,
  public.expenses,
  public.expense_budgets
from public, anon, authenticated, service_role;

grant select, delete on table
  public.expense_categories,
  public.expenses,
  public.expense_budgets
to authenticated;

grant insert (id, household_id, name, icon, color, position)
  on table public.expense_categories to authenticated;
grant update (name, icon, color, position)
  on table public.expense_categories to authenticated;

grant insert (id, household_id, spent_on, amount_cents, category_id, paid_by, note)
  on table public.expenses to authenticated;
grant update (spent_on, amount_cents, category_id, paid_by, note)
  on table public.expenses to authenticated;

-- Category and month of a budget row never change: only its amount
grant insert (id, household_id, category_id, valid_from, amount_cents)
  on table public.expense_budgets to authenticated;
grant update (amount_cents)
  on table public.expense_budgets to authenticated;

alter table public.expense_categories enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_budgets enable row level security;

create policy expense_categories_member on public.expense_categories
  for all to authenticated
  using (private.is_household_member(household_id))
  with check (private.is_household_member(household_id));

create policy expenses_member on public.expenses
  for all to authenticated
  using (private.is_household_member(household_id))
  with check (private.is_household_member(household_id));

create policy expense_budgets_member on public.expense_budgets
  for all to authenticated
  using (private.is_household_member(household_id))
  with check (private.is_household_member(household_id));

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table
  public.expense_categories,
  public.expenses,
  public.expense_budgets;
