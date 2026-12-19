import type { Metadata } from "next";
import { signOut } from "@/app/auth-actions";
import { NewPasswordForm } from "@/app/reset-password/NewPasswordForm";
import { EarlyAccessPanel } from "@/components/CoffeeLink";
import { getProfile, requireViewer } from "@/lib/data";
import { EmailForm, ProfileForm } from "./SettingsForms";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const viewer = await requireViewer();
  const profile = await getProfile();
  return (
    <>
      <h1>Settings</h1>
      <p className="sub">Your profile, sign-in details, sessions and plan.</p>
      <div className="grid2b" style={{ maxWidth: 980 }}>
        <section className="panel">
          <h2>Profile</h2>
          <ProfileForm demo={viewer.demo} name={profile.displayName ?? ""} timezone={profile.timezone ?? ""} />
        </section>
        <section className="panel">
          <h2>Email</h2>
          <EmailForm demo={viewer.demo} email={viewer.email ?? ""} />
        </section>
        <section className="panel">
          <h2>Password</h2>
          <p className="sub" style={{ fontSize: 14 }}>If you signed up with Google or a sign-in link, this sets a password so you can also sign in with email.</p>
          <NewPasswordForm demo={viewer.demo} from="settings" />
        </section>
        <section className="panel">
          <h2>Sessions</h2>
          <p className="sub" style={{ fontSize: 14 }}>Sign out of Tradopus on this device, or on every device and browser where you&apos;re signed in.</p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
            <form action={signOut}><button className="btn ghost" type="submit" disabled={viewer.demo}>Sign out</button></form>
            <form action={signOut}>
              <input type="hidden" name="everywhere" value="on" />
              <button className="btn danger" type="submit" disabled={viewer.demo}>Sign out everywhere</button>
            </form>
          </div>
        </section>
        <EarlyAccessPanel />
      </div>
    </>
  );
}
