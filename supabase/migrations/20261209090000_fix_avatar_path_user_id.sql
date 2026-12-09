-- 2026-12-09 — the avatar path constraint rejected every Better Auth id.
--
-- `profiles.avatar_path` is `<user id>/avatar-<id>.<ext>`. The original check
-- only allowed `[0-9a-fA-F-]` in the user-id segment, which matches the old
-- uuid/hex scaffold but not a Better Auth id: those are 32 characters from
-- `a-z A-Z 0-9` (see @better-auth/core's generateId). Every upload therefore
-- failed the check, while /api/avatar had already validated the path itself.
--
-- The filename half is unchanged. Only the folder half is widened to the
-- alphabet Better Auth actually uses.

begin;

alter table public.profiles drop constraint if exists profiles_avatar_path_format_check;

alter table public.profiles add constraint profiles_avatar_path_format_check
  check (
    avatar_path is null
    or avatar_path ~ '^[A-Za-z0-9-]{1,64}/avatar-[0-9a-zA-Z-]{8,36}\.(jpg|jpeg|png|webp|gif)$'
  );

commit;
