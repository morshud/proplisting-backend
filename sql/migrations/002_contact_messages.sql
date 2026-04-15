-- 002_contact_messages.sql
-- Contact Us + Agent Inquiry messages

create table if not exists contact_messages (
  id uuid primary key,
  type text not null check (type in ('contact_us', 'agent_inquiry')),
  property_id uuid references properties(id) on delete set null,
  agent_email text,
  name text not null,
  email text not null,
  phone text,
  subject text,
  message text not null,
  ip text,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists contact_messages_type_idx on contact_messages (type);
create index if not exists contact_messages_property_id_idx on contact_messages (property_id);
create index if not exists contact_messages_created_at_idx on contact_messages (created_at desc);
