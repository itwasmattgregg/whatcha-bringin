/** Deletes phone numbers left from the old sign-in. Safe to re-run. */
import { getClient, getDb } from '../lib/db';
import { removePhoneNumbers } from '../lib/removePhoneNumbers';

async function main() {
  const { userCount, inviteCount } = await removePhoneNumbers(await getDb());
  console.log(
    `Removed phone numbers from ${userCount} users and ${inviteCount} invites`
  );
}

main()
  .catch((error) => {
    console.error('Failed to remove phone numbers:', error);
    process.exitCode = 1;
  })
  .finally(async () => (await getClient()).close());
