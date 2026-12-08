-- D-081: demo accounts lose the "demo_" prefix (demo_ceo -> ceo, demo_engineer2 -> engineer2, ...).
-- Updates the sign-in email (auth.users and its email identity), the username kept in the user's
-- metadata, and profiles.username. Passwords and ids do not change.

update auth.identities
set identity_data = jsonb_set(identity_data, '{email}', to_jsonb(substring(identity_data->>'email' from 6))),
    updated_at = now()
where provider = 'email' and identity_data->>'email' like 'demo\_%@probuild.local';

update auth.users
set email = substring(email from 6),
    raw_user_meta_data = jsonb_set(coalesce(raw_user_meta_data, '{}'::jsonb), '{username}',
      to_jsonb(split_part(substring(email from 6), '@', 1))),
    updated_at = now()
where email like 'demo\_%@probuild.local';

update public.profiles
set username = substring(username from 6)
where username like 'demo\_%';
