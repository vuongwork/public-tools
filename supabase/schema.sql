-- Chia Tiền Nhóm: chia sẻ chỉ-xem. Dán toàn bộ file này vào Supabase > SQL Editor > Run.
-- Bảng bị khóa hoàn toàn (RLS bật, không có policy). Trình duyệt chỉ gọi được 4 hàm bên dưới.
-- Khóa "anon" công khai nên an toàn: ai có id mới đọc được, ai có token mới ghi/xóa được.

create table if not exists public.shares (
  id          uuid primary key default gen_random_uuid(),
  token_hash  text        not null,
  data        jsonb       not null,
  updated_at  timestamptz not null default now()
);

alter table public.shares enable row level security;
revoke all on table public.shares from anon, authenticated;

-- Tạo link mới. Trả { id, token }. token chỉ trả đúng một lần, DB chỉ lưu bản băm.
create or replace function public.create_share(p_data jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id    uuid := gen_random_uuid();
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if p_data is null or octet_length(p_data::text) > 60000 then
    raise exception 'invalid data';
  end if;
  insert into shares (id, token_hash, data)
  values (v_id, encode(sha256(convert_to(v_token, 'utf8')), 'hex'), p_data);
  return jsonb_build_object('id', v_id, 'token', v_token);
end $$;

-- Cập nhật số liệu. Trả true nếu token đúng.
create or replace function public.push_share(p_id uuid, p_token text, p_data jsonb)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_rows int;
begin
  if p_data is null or octet_length(p_data::text) > 60000 then
    raise exception 'invalid data';
  end if;
  update shares set data = p_data, updated_at = now()
   where id = p_id and token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'utf8')), 'hex');
  get diagnostics v_rows = row_count;
  return v_rows = 1;
end $$;

-- Đọc (ai có id cũng đọc được). Trả { data, updated_at } hoặc null.
create or replace function public.get_share(p_id uuid)
returns jsonb language sql security definer set search_path = public stable as $$
  select jsonb_build_object('data', data, 'updated_at', updated_at) from shares where id = p_id;
$$;

-- Ngừng chia sẻ. Trả true nếu token đúng.
create or replace function public.delete_share(p_id uuid, p_token text)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_rows int;
begin
  delete from shares
   where id = p_id and token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'utf8')), 'hex');
  get diagnostics v_rows = row_count;
  return v_rows = 1;
end $$;

revoke all on function public.create_share(jsonb), public.push_share(uuid, text, jsonb),
                       public.get_share(uuid), public.delete_share(uuid, text) from public;
grant execute on function public.create_share(jsonb), public.push_share(uuid, text, jsonb),
                          public.get_share(uuid), public.delete_share(uuid, text) to anon;
