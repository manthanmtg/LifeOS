import { demo } from "./demo";
import { Rich } from "../engine/shared";
export default function SampleResume() {
  return (
    <main className="mx-auto max-w-2xl space-y-6 px-6 py-12">
      <p className="text-sm font-medium">Demo content · Sample résumé</p>
      <h1 className="text-4xl font-semibold">{demo.full_name}</h1>
      <p>{demo.sub_headline}</p>
      <h2 className="text-xl font-semibold">Experience</h2>
      {demo.experience?.map((role) => (
        <section key={role.title}>
          <h3 className="font-medium">{role.title}</h3>
          <p>{role.period}</p>
          <Rich text={role.summary} />
        </section>
      ))}
      <h2 className="text-xl font-semibold">Expertise</h2>
      <p>{demo.skills.join(" · ")}</p>
    </main>
  );
}
