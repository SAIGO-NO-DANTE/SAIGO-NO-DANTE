-- Run against a configured development database; every fixture is rolled back.
begin;
do $$
declare deck uuid; pin text := repeat('1', 64); bad text := repeat('2', 64); old_key text := repeat('a', 64); new_key text := repeat('b', 64);
begin
  assert not has_function_privilege('anon', 'limbus.guest_pin_recover(text, uuid, text, text)', 'execute')
    and not has_function_privilege('authenticated', 'limbus.guest_pin_recover(text, uuid, text, text)', 'execute'), 'the function is service-role only';
  assert has_function_privilege('service_role', 'limbus.guest_pin_recover(text, uuid, text, text)', 'execute')
    and has_table_privilege('service_role', 'limbus.guest_authorship', 'update'), 'the service role runs it and may change authorship';

  -- Decks and plans keep the password next to the key that wrote them.
  select d.id into deck from limbus.decks d where not exists(select 1 from limbus.guest_authorship g where g.deck_id = d.id) limit 1;
  assert deck is not null, 'A deck without a guest key row is needed for the deck test';
  insert into limbus.guest_authorship(deck_id, key_hash, pin_hash) values(deck, old_key, pin);
  assert limbus.guest_pin_recover('plan', deck, pin, new_key) = 'none';

  begin update limbus.guest_authorship set pin_hash = '482100' where deck_id = deck; assert false, 'digits are not stored';
  exception when check_violation then null; end;
  begin update limbus.guest_authorship set pin_fails = 6 where deck_id = deck; assert false, 'at most five tries are counted';
  exception when check_violation then null; end;

  -- No hash is a wrong password, not a pass.
  assert limbus.guest_pin_recover('deck', deck, null, new_key) = 'wrong';
  assert (select key_hash = old_key from limbus.guest_authorship where deck_id = deck), 'a null hash takes nothing';
  update limbus.guest_authorship set pin_fails = 0, pin_failed_at = null where deck_id = deck;

  -- A wrong try is counted; the right password hands the post to the new key and clears the count.
  assert limbus.guest_pin_recover('deck', deck, bad, new_key) = 'wrong';
  assert (select pin_fails = 1 and key_hash = old_key from limbus.guest_authorship where deck_id = deck), 'one try used, still the old key';
  assert limbus.guest_pin_recover('deck', deck, pin, new_key) = 'ok';
  assert (select key_hash = new_key and pin_fails = 0 and pin_failed_at is null from limbus.guest_authorship where deck_id = deck), 'handed over';

  -- Five wrong tries lock it, for the right password too, until 24 hours after the last try.
  for i in 1..5 loop assert limbus.guest_pin_recover('deck', deck, bad, old_key) = 'wrong'; end loop;
  assert limbus.guest_pin_recover('deck', deck, pin, old_key) = 'locked';
  assert limbus.guest_pin_recover('deck', deck, bad, old_key) = 'locked';
  assert (select key_hash = new_key and pin_fails = 5 from limbus.guest_authorship where deck_id = deck), 'a locked try changes nothing';
  update limbus.guest_authorship set pin_failed_at = now() - interval '25 hours' where deck_id = deck;
  assert limbus.guest_pin_recover('deck', deck, bad, old_key) = 'wrong';
  assert (select pin_fails = 1 from limbus.guest_authorship where deck_id = deck), 'the count starts again after the lock';
  assert limbus.guest_pin_recover('deck', deck, pin, old_key) = 'ok';

  -- No password, no post, no such kind.
  update limbus.guest_authorship set pin_hash = null where deck_id = deck;
  assert limbus.guest_pin_recover('deck', deck, pin, new_key) = 'none';
  assert limbus.guest_pin_recover('deck', gen_random_uuid(), pin, new_key) = 'none';
  assert limbus.guest_pin_recover('comment', deck, pin, new_key) = 'none';
end $$;
rollback;
