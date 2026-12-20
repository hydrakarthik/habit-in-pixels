SET local check_function_bodies = off;

CREATE TABLE "public"."community_profiles" (
  "user_id"      uuid                     NOT NULL,
  "friend_code"  text                     NOT NULL,
  "display_name" text                     NOT NULL,
  "avatar_id"    text                     NOT NULL DEFAULT 'adventurer'::text,
  "sharing"      boolean                  NOT NULL DEFAULT false,
  "level"        integer                  NOT NULL DEFAULT 1,
  "streak"       integer                  NOT NULL DEFAULT 0,
  "weekly_xp"    integer                  NOT NULL DEFAULT 0,
  "updated_at"   timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "community_profiles_avatar_length" CHECK (((char_length(avatar_id) >= 1) AND (char_length(avatar_id) <= 30))),
  CONSTRAINT "community_profiles_code_format" CHECK ((friend_code ~ '^HIP-[A-Z0-9]{4}$'::text)),
  CONSTRAINT "community_profiles_friend_code_key" UNIQUE (friend_code),
  CONSTRAINT "community_profiles_level_range" CHECK (((level >= 1) AND (level <= 1000))),
  CONSTRAINT "community_profiles_name_length" CHECK (((char_length(display_name) >= 1) AND (char_length(display_name) <= 20))),
  CONSTRAINT "community_profiles_pkey" PRIMARY KEY (user_id),
  CONSTRAINT "community_profiles_streak_range" CHECK (((streak >= 0) AND (streak <= 100000))),
  CONSTRAINT "community_profiles_weekly_xp_range" CHECK (((weekly_xp >= 0) AND (weekly_xp <= 100000)))
);

ALTER TABLE "public"."community_profiles"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."daily_records" (
  "id"       uuid NOT NULL DEFAULT gen_random_uuid(),
  "user_id"  uuid NOT NULL,
  "date"     date NOT NULL,
  "habit_id" uuid NOT NULL,
  CONSTRAINT "daily_records_pkey" PRIMARY KEY (id),
  CONSTRAINT "daily_records_user_habit_date_key" UNIQUE (user_id, habit_id, date)
);

ALTER TABLE "public"."daily_records"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."friend_requests" (
  "id"           uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "from_user"    uuid                     NOT NULL,
  "to_user"      uuid                     NOT NULL,
  "status"       text                     NOT NULL DEFAULT 'PENDING'::text,
  "created_at"   timestamp with time zone NOT NULL DEFAULT now(),
  "responded_at" timestamp with time zone,
  CONSTRAINT "friend_requests_not_self" CHECK ((from_user <> to_user)),
  CONSTRAINT "friend_requests_pkey" PRIMARY KEY (id),
  CONSTRAINT "friend_requests_status_check" CHECK ((status = ANY (ARRAY['PENDING'::text, 'ACCEPTED'::text])))
);

ALTER TABLE "public"."friend_requests"
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."friend_requests"
  REPLICA IDENTITY FULL;

CREATE TABLE "public"."habits" (
  "id"         uuid    NOT NULL DEFAULT gen_random_uuid(),
  "user_id"    uuid    NOT NULL,
  "title"      text    NOT NULL,
  "icon"       text    NOT NULL,
  "xp_reward"  integer NOT NULL,
  "start_date" date    NOT NULL,
  CONSTRAINT "habits_pkey" PRIMARY KEY (id),
  CONSTRAINT "habits_title_length_check" CHECK (((char_length(title) >= 1) AND (char_length(title) <= 60))),
  CONSTRAINT "habits_xp_reward_check" CHECK (((xp_reward >= 1) AND (xp_reward <= 500)))
);

ALTER TABLE "public"."habits"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."notification_log" (
  "id"         uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "user_id"    uuid                     NOT NULL,
  "kind"       text                     NOT NULL,
  "ref_id"     uuid,
  "local_date" date                     NOT NULL,
  "sent_at"    timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "notification_log_kind_check" CHECK ((kind = ANY (ARRAY['MORNING'::text, 'EVENING'::text, 'HABIT'::text]))),
  CONSTRAINT "notification_log_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."notification_log"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."push_subscriptions" (
  "id"           uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "user_id"      uuid                     NOT NULL,
  "device_label" text                     NOT NULL,
  "subscription" jsonb                    NOT NULL,
  "created_at"   timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."push_subscriptions"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."user_profiles" (
  "user_id"                   uuid                   NOT NULL,
  "player_name"               text                   NOT NULL DEFAULT 'KARTHIK'::text,
  "total_xp"                  integer                NOT NULL DEFAULT 0,
  "level"                     integer                NOT NULL DEFAULT 1,
  "current_streak"            integer                NOT NULL DEFAULT 0,
  "longest_streak"            integer                NOT NULL DEFAULT 0,
  "morning_reminder_time"     time without time zone NOT NULL DEFAULT '08:00:00'::time WITHOUT time zone,
  "evening_streak_alert_time" time without time zone NOT NULL DEFAULT '20:30:00'::time WITHOUT time zone,
  "notifications_enabled"     boolean                NOT NULL DEFAULT false,
  "timezone"                  text                   NOT NULL DEFAULT 'UTC'::text,
  "unlocked_achievements"     jsonb                  NOT NULL DEFAULT '[]'::jsonb,
  CONSTRAINT "user_profiles_pkey" PRIMARY KEY (user_id)
);

ALTER TABLE "public"."user_profiles"
  ENABLE ROW LEVEL SECURITY;

CREATE TYPE "public"."day_status" AS ENUM (
  'UNSCHEDULED',
  'SCHEDULED_PENDING',
  'COMPLETED',
  'MISSED'
);

ALTER TABLE "public"."daily_records"
  ADD COLUMN "status" public.day_status NOT NULL;

ALTER TABLE "public"."daily_records"
  ADD COLUMN "completed_at" timestamp WITH time zone;

ALTER TABLE "public"."daily_records"
  ADD COLUMN "habit_title_snapshot" text NOT NULL;

ALTER TABLE "public"."daily_records"
  ADD COLUMN "xp_awarded" integer NOT NULL DEFAULT 0;

CREATE TYPE "public"."repeat_type" AS ENUM (
  'DAILY',
  'SPECIFIC_WEEKDAYS',
  'X_DAYS_PER_WEEK',
  'CUSTOM'
);

ALTER TABLE "public"."habits"
  ADD COLUMN "repeat_type" public.repeat_type NOT NULL;

ALTER TABLE "public"."habits"
  ADD COLUMN "repeat_days" integer[] NOT NULL DEFAULT '{}'::integer[];

ALTER TABLE "public"."habits"
  ADD COLUMN "reminder_time" time WITHOUT time zone;

ALTER TABLE "public"."habits"
  ADD COLUMN "is_archived" boolean NOT NULL DEFAULT false;

ALTER TABLE "public"."habits"
  ADD COLUMN "archived_on" date;

ALTER TABLE "public"."habits"
  ADD COLUMN "created_at" timestamp WITH time zone NOT NULL DEFAULT now();

CREATE OR REPLACE FUNCTION public.ensure_community_profile (
  p_name   text,
  p_avatar text
)
  RETURNS public.community_profiles
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
declare
  v_uid uuid := public.require_uid();
  v_row public.community_profiles;
  v_code text;
  v_chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  i int;
begin
  select * into v_row from public.community_profiles where user_id = v_uid;
  if found then
    return v_row;
  end if;

  loop
    v_code := 'HIP-';
    for i in 1..4 loop
      v_code := v_code || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
    end loop;
    exit when not exists (select 1 from public.community_profiles where friend_code = v_code);
  end loop;

  insert into public.community_profiles (user_id, friend_code, display_name, avatar_id)
  values (
    v_uid,
    v_code,
    left(coalesce(nullif(trim(p_name), ''), 'Player'), 20),
    left(coalesce(nullif(trim(p_avatar), ''), 'adventurer'), 30)
  )
  returning * into v_row;
  return v_row;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."ensure_community_profile"(text, text) FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.list_connections()
  RETURNS TABLE (
    request_id   uuid,
    relation     text,
    other_user   uuid,
    display_name text,
    avatar_id    text,
    friend_code  text,
    sharing      boolean,
    level        integer,
    streak       integer,
    weekly_xp    integer,
    updated_at   timestamp with time zone,
    created_at   timestamp with time zone
  )
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
  select
    r.id,
    case
      when r.status = 'ACCEPTED' then 'FRIEND'
      when r.to_user = auth.uid() then 'INCOMING'
      else 'OUTGOING'
    end,
    p.user_id,
    p.display_name,
    p.avatar_id,
    p.friend_code,
    p.sharing and r.status = 'ACCEPTED',
    case when p.sharing and r.status = 'ACCEPTED' then p.level end,
    case when p.sharing and r.status = 'ACCEPTED' then p.streak end,
    case when p.sharing and r.status = 'ACCEPTED' then p.weekly_xp end,
    case when p.sharing and r.status = 'ACCEPTED' then p.updated_at end,
    r.created_at
  from public.friend_requests r
  join public.community_profiles p
    on p.user_id = case when r.from_user = auth.uid() then r.to_user else r.from_user end
  where auth.uid() is not null
    and (r.from_user = auth.uid() or r.to_user = auth.uid())
  order by r.created_at desc;
$function$;

REVOKE ALL ON FUNCTION "public"."list_connections"() FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.profile_qualifying_dates (
  p_user uuid
)
  RETURNS SETOF date
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
  select dr.date
  from public.daily_records dr
  where dr.user_id = p_user
  group by dr.date
  having count(*) filter (where dr.status <> 'UNSCHEDULED') > 0
     and count(*) filter (where dr.status not in ('UNSCHEDULED', 'COMPLETED')) = 0;
$function$;

REVOKE ALL ON FUNCTION "public"."profile_qualifying_dates"(uuid) FROM PUBLIC, "anon", "authenticated";

CREATE OR REPLACE FUNCTION public.recompute_profile (
  p_user uuid
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
declare
  v_today   date := (now() at time zone 'UTC')::date;
  v_anchor  date;
  v_total   int;
  v_level   int := 1;
  v_current int := 0;
  v_longest int := 0;
begin
  if p_user is null then
    return;
  end if;

  select coalesce(sum(xp_awarded), 0)::int
    into v_total
    from public.daily_records
   where user_id = p_user
     and status = 'COMPLETED';

  -- cumulative(L + 1) = L * (50 * (L + 1) + 300). Climb while the next level is reached.
  while v_level * (50 * (v_level + 1) + 300) <= v_total loop
    v_level := v_level + 1;
  end loop;

  -- Today counts when it qualifies. Otherwise the streak is anchored at yesterday.
  v_anchor := case
    when exists (
      select 1 from public.profile_qualifying_dates(p_user) as qd(d) where d = v_today
    ) then v_today
    else v_today - 1
  end;

  -- Group consecutive qualifying dates into islands. A date minus its row number
  -- is constant within a run. Only dates up to today count toward the current run.
  v_current := (
    with islands as (
      select d, d - (row_number() over (order by d))::int as grp
      from public.profile_qualifying_dates(p_user) as qd(d)
      where d <= v_today
    )
    select count(*)::int
    from islands
    where grp = (select grp from islands where d = v_anchor)
  );

  v_longest := coalesce((
    with islands as (
      select d, d - (row_number() over (order by d))::int as grp
      from public.profile_qualifying_dates(p_user) as qd(d)
    ),
    runs as (
      select count(*) as len
      from islands
      group by grp
    )
    select max(len)::int from runs
  ), 0);

  v_longest := greatest(v_longest, v_current);

  -- Skip the write when the auth user is already gone (cascade delete).
  insert into public.user_profiles (user_id, total_xp, level, current_streak, longest_streak)
  select p_user, v_total, v_level, v_current, v_longest
  where exists (select 1 from auth.users where id = p_user)
  on conflict (user_id) do update
    set total_xp       = excluded.total_xp,
        level          = excluded.level,
        current_streak = excluded.current_streak,
        longest_streak = excluded.longest_streak;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."recompute_profile"(uuid) FROM PUBLIC, "anon", "authenticated";

CREATE OR REPLACE FUNCTION public.remove_friend (
  p_other uuid
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
declare
  v_uid uuid := public.require_uid();
begin
  delete from public.friend_requests
   where least(from_user, to_user) = least(v_uid, p_other)
     and greatest(from_user, to_user) = greatest(v_uid, p_other)
     and (status = 'ACCEPTED' or from_user = v_uid);
end;
$function$;

REVOKE ALL ON FUNCTION "public"."remove_friend"(uuid) FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.require_uid()
  RETURNS uuid
  LANGUAGE plpgsql
  STABLE
  AS $function$
declare v uuid := auth.uid();
begin
  if v is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;
  return v;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."require_uid"() FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.respond_friend_request (
  p_request uuid,
  p_accept  boolean
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
declare
  v_uid uuid := public.require_uid();
begin
  if p_accept then
    update public.friend_requests
       set status = 'ACCEPTED', responded_at = now()
     where id = p_request and to_user = v_uid and status = 'PENDING';
  else
    delete from public.friend_requests
     where id = p_request and to_user = v_uid and status = 'PENDING';
  end if;
  if not found then
    raise exception 'That request is no longer pending.' using errcode = 'P0002';
  end if;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."respond_friend_request"(uuid, boolean) FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.send_friend_request (
  p_code text
)
  RETURNS text
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
declare
  v_uid uuid := public.require_uid();
  v_target uuid;
  v_req public.friend_requests;
begin
  select user_id into v_target
  from public.community_profiles
  where friend_code = upper(trim(p_code));

  if v_target is null then
    raise exception 'No player has the code %.', upper(trim(p_code)) using errcode = 'P0002';
  end if;
  if v_target = v_uid then
    raise exception 'That''s your own code.' using errcode = '22023';
  end if;

  select * into v_req from public.friend_requests
  where least(from_user, to_user) = least(v_uid, v_target)
    and greatest(from_user, to_user) = greatest(v_uid, v_target);

  if found then
    if v_req.status = 'ACCEPTED' then
      return 'ALREADY_FRIENDS';
    elsif v_req.from_user = v_uid then
      return 'ALREADY_SENT';
    else
      update public.friend_requests set status = 'ACCEPTED', responded_at = now() where id = v_req.id;
      return 'ACCEPTED';
    end if;
  end if;

  insert into public.friend_requests (from_user, to_user) values (v_uid, v_target);
  return 'SENT';
end;
$function$;

REVOKE ALL ON FUNCTION "public"."send_friend_request"(text) FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.trg_community_profiles_keep_code()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  AS $function$
begin
  new.friend_code := old.friend_code;
  new.user_id := old.user_id;
  new.updated_at := now();
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.trg_daily_records_recompute_profile()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
begin
  if tg_op = 'DELETE' then
    perform public.recompute_profile(old.user_id);
    return old;
  end if;

  perform public.recompute_profile(new.user_id);
  return new;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."trg_daily_records_recompute_profile"() FROM PUBLIC, "anon", "authenticated";

ALTER TABLE "public"."community_profiles"
  ADD CONSTRAINT "community_profiles_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."daily_records"
  ADD CONSTRAINT "daily_records_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."daily_records"
  ADD CONSTRAINT "daily_records_written_status_check"
    CHECK ((status = ANY (ARRAY['SCHEDULED_PENDING'::public.day_status, 'COMPLETED'::public.day_status, 'MISSED'::public.day_status])));

ALTER TABLE "public"."friend_requests"
  ADD CONSTRAINT "friend_requests_from_user_fkey" FOREIGN KEY (from_user) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."friend_requests"
  ADD CONSTRAINT "friend_requests_to_user_fkey" FOREIGN KEY (to_user) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."daily_records"
  ADD CONSTRAINT "daily_records_habit_id_fkey" FOREIGN KEY (habit_id) REFERENCES public.habits(id) ON DELETE RESTRICT;

ALTER TABLE "public"."habits"
  ADD CONSTRAINT "habits_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."notification_log"
  ADD CONSTRAINT "notification_log_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."push_subscriptions"
  ADD CONSTRAINT "push_subscriptions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."user_profiles"
  ADD CONSTRAINT "user_profiles_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

CREATE INDEX daily_records_date_idx ON public.daily_records USING btree (date);

CREATE INDEX daily_records_user_id_idx ON public.daily_records USING btree (user_id);

CREATE INDEX friend_requests_from_user_idx ON public.friend_requests USING btree (from_user);

CREATE UNIQUE INDEX friend_requests_pair_key ON public.friend_requests USING btree (LEAST(from_user, to_user), GREATEST(from_user, to_user));

CREATE INDEX friend_requests_to_user_idx ON public.friend_requests USING btree (to_user);

CREATE INDEX habits_user_id_idx ON public.habits USING btree (user_id);

CREATE UNIQUE INDEX notification_log_dedupe_key ON public.notification_log USING btree (user_id, kind, COALESCE(ref_id, '00000000-0000-0000-0000-000000000000'::uuid), local_date);

CREATE INDEX push_subscriptions_user_id_idx ON public.push_subscriptions USING btree (user_id);

CREATE TRIGGER community_profiles_keep_code
  BEFORE UPDATE ON public.community_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_community_profiles_keep_code();

CREATE TRIGGER daily_records_recompute_profile
  AFTER INSERT OR DELETE OR UPDATE ON public.daily_records
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_daily_records_recompute_profile();

CREATE POLICY "community_profiles_select_own" ON "public"."community_profiles"
  FOR SELECT
  TO "authenticated"
  USING ((user_id = auth.uid()));

CREATE POLICY "community_profiles_update_own" ON "public"."community_profiles"
  FOR UPDATE
  TO "authenticated"
  USING ((user_id = auth.uid()))
  WITH CHECK ((user_id = auth.uid()));

CREATE POLICY "daily_records_delete_own" ON "public"."daily_records"
  FOR DELETE
  TO "authenticated"
  USING ((user_id = auth.uid()));

CREATE POLICY "daily_records_insert_own" ON "public"."daily_records"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((user_id = auth.uid()));

CREATE POLICY "daily_records_select_own" ON "public"."daily_records"
  FOR SELECT
  TO "authenticated"
  USING ((user_id = auth.uid()));

CREATE POLICY "daily_records_update_own" ON "public"."daily_records"
  FOR UPDATE
  TO "authenticated"
  USING ((user_id = auth.uid()))
  WITH CHECK ((user_id = auth.uid()));

CREATE POLICY "friend_requests_select_own" ON "public"."friend_requests"
  FOR SELECT
  TO "authenticated"
  USING (((from_user = auth.uid()) OR (to_user = auth.uid())));

CREATE POLICY "habits_delete_own" ON "public"."habits"
  FOR DELETE
  TO "authenticated"
  USING ((user_id = auth.uid()));

CREATE POLICY "habits_insert_own" ON "public"."habits"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((user_id = auth.uid()));

CREATE POLICY "habits_select_own" ON "public"."habits"
  FOR SELECT
  TO "authenticated"
  USING ((user_id = auth.uid()));

CREATE POLICY "habits_update_own" ON "public"."habits"
  FOR UPDATE
  TO "authenticated"
  USING ((user_id = auth.uid()))
  WITH CHECK ((user_id = auth.uid()));

CREATE POLICY "push_subscriptions_delete_own" ON "public"."push_subscriptions"
  FOR DELETE
  TO "authenticated"
  USING ((user_id = auth.uid()));

CREATE POLICY "push_subscriptions_insert_own" ON "public"."push_subscriptions"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((user_id = auth.uid()));

CREATE POLICY "push_subscriptions_select_own" ON "public"."push_subscriptions"
  FOR SELECT
  TO "authenticated"
  USING ((user_id = auth.uid()));

CREATE POLICY "push_subscriptions_update_own" ON "public"."push_subscriptions"
  FOR UPDATE
  TO "authenticated"
  USING ((user_id = auth.uid()))
  WITH CHECK ((user_id = auth.uid()));

CREATE POLICY "user_profiles_delete_own" ON "public"."user_profiles"
  FOR DELETE
  TO "authenticated"
  USING ((user_id = auth.uid()));

CREATE POLICY "user_profiles_insert_own" ON "public"."user_profiles"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((user_id = auth.uid()));

CREATE POLICY "user_profiles_select_own" ON "public"."user_profiles"
  FOR SELECT
  TO "authenticated"
  USING ((user_id = auth.uid()));

CREATE POLICY "user_profiles_update_own" ON "public"."user_profiles"
  FOR UPDATE
  TO "authenticated"
  USING ((user_id = auth.uid()))
  WITH CHECK ((user_id = auth.uid()));

ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."daily_records";

ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."friend_requests";

ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."user_profiles";

GRANT EXECUTE ON FUNCTION "public"."ensure_community_profile"(text, text) TO "authenticated";
GRANT EXECUTE ON FUNCTION "public"."ensure_community_profile"(text, text) TO "service_role";
GRANT EXECUTE ON FUNCTION "public"."list_connections"() TO "authenticated";
GRANT EXECUTE ON FUNCTION "public"."list_connections"() TO "service_role";
GRANT EXECUTE ON FUNCTION "public"."profile_qualifying_dates"(uuid) TO "service_role";
GRANT EXECUTE ON FUNCTION "public"."recompute_profile"(uuid) TO "service_role";
GRANT EXECUTE ON FUNCTION "public"."remove_friend"(uuid) TO "authenticated";
GRANT EXECUTE ON FUNCTION "public"."remove_friend"(uuid) TO "service_role";
GRANT EXECUTE ON FUNCTION "public"."require_uid"() TO "authenticated";
GRANT EXECUTE ON FUNCTION "public"."require_uid"() TO "service_role";
GRANT EXECUTE ON FUNCTION "public"."respond_friend_request"(uuid, boolean) TO "authenticated";
GRANT EXECUTE ON FUNCTION "public"."respond_friend_request"(uuid, boolean) TO "service_role";
GRANT EXECUTE ON FUNCTION "public"."send_friend_request"(text) TO "authenticated";
GRANT EXECUTE ON FUNCTION "public"."send_friend_request"(text) TO "service_role";
GRANT EXECUTE ON FUNCTION "public"."trg_daily_records_recompute_profile"() TO "service_role";

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "public"."community_profiles" TO "anon", "authenticated", "service_role";
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "public"."daily_records" TO "anon", "authenticated", "service_role";
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "public"."friend_requests" TO "anon", "authenticated", "service_role";
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "public"."habits" TO "anon", "authenticated", "service_role";
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "public"."notification_log" TO "anon", "authenticated", "service_role";
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "public"."push_subscriptions" TO "anon", "authenticated", "service_role";
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "public"."user_profiles" TO "anon", "authenticated", "service_role";