-- Substack Proofread schema. RLS is enabled with NO policies on purpose:
-- every access path goes through Next.js API routes using the service role.

create table settings (
  id int primary key default 1 check (id = 1), -- single row
  subdomain text not null,
  cookie_ciphertext text, -- AES-256-GCM encrypted connect.sid
  updated_at timestamptz not null default now()
);

create table review_sessions (
  id uuid primary key default gen_random_uuid(),
  substack_draft_id bigint not null,
  draft_title text,
  share_token text not null unique,
  doc jsonb not null,           -- editor-side ProseMirror JSON (with suggestion/comment marks)
  original_doc jsonb not null,  -- pristine Substack pull, for fidelity diff + restore
  status text not null default 'open' check (status in ('open','pushed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  pushed_at timestamptz
);

create table comments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references review_sessions(id) on delete cascade,
  mark_id text not null,        -- ties to the comment mark's id attr in the doc
  author_name text not null,
  body text not null,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

create index comments_session_idx on comments(session_id);
create index review_sessions_token_idx on review_sessions(share_token);

alter table settings enable row level security;
alter table review_sessions enable row level security;
alter table comments enable row level security;
