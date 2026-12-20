-- New accounts are named 'Player'. The old default was the Demo Mode player's name.
alter table public.user_profiles alter column player_name set default 'Player';
