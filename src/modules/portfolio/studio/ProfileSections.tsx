"use client";
import { memo } from "react";
import { Plus, Trash2 } from "lucide-react";
import { labels, type Extras } from "../engine/content";
const input =
  "mt-1 block w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-zinc-50";
const fields = {
  projects: {
    title: "Project title",
    summary: "Summary",
    image: "Image URL",
    alt: "Image description",
    url: "Project URL",
    study: "Case study",
  },
  experience: {
    title: "Role and organisation",
    period: "Dates",
    summary: "Experience",
  },
  highlights: { title: "Metric or achievement", summary: "Context" },
};
const ProfileSections = memo(function ProfileSections({
  value,
  update,
  saving,
}: {
  value: Extras;
  update: (patch: Extras) => void;
  saving: boolean;
}) {
  return (
    <fieldset
      disabled={saving}
      className="space-y-5 rounded-2xl border border-zinc-800 bg-zinc-900 p-5 text-sm"
    >
      <h3 className="font-semibold">Work & highlights</h3>
      <p className="text-zinc-400">
        Optional sections publish with your profile. Bio, summaries and case
        studies support Markdown.
      </p>
      <label className="block">
        Profile photo URL
        <input
          className={input}
          type="url"
          placeholder="https://"
          value={value.photo || ""}
          onChange={(e) => update({ photo: e.target.value })}
        />
      </label>
      {(["projects", "experience", "highlights"] as const).map((key) => {
        const items: Record<string, string>[] = value[key] || [];
        return (
          <div className="space-y-3" key={key}>
            <div className="flex items-center justify-between">
              <h4>{labels[key]}</h4>
              <button
                className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-3 py-2"
                onClick={() =>
                  update({
                    [key]: [
                      ...items,
                      Object.fromEntries(
                        Object.keys(fields[key]).map((k) => [k, ""]),
                      ),
                    ],
                  })
                }
              >
                <Plus size={15} />
                Add{" "}
                {key === "projects"
                  ? "project"
                  : key === "experience"
                    ? "role"
                    : "highlight"}
              </button>
            </div>
            {items.map((item, index) => (
              <div
                key={index}
                className="space-y-3 rounded-xl border border-zinc-700 p-4"
              >
                {Object.entries(fields[key]).map(([field, label]) => {
                  const props = {
                    className: input,
                    value: item[field] ?? "",
                    onChange: (
                      e: React.ChangeEvent<
                        HTMLInputElement | HTMLTextAreaElement
                      >,
                    ) =>
                      update({
                        [key]: items.map((row, i) =>
                          index === i
                            ? { ...row, [field]: e.target.value }
                            : row,
                        ),
                      }),
                  };
                  return (
                    <label key={field} className="block text-xs text-zinc-300">
                      {label}
                      {field === "title" ? " (required)" : ""}
                      {field === "summary" || field === "study" ? (
                        <textarea rows={field === "study" ? 6 : 3} {...props} />
                      ) : (
                        <input
                          type={label.endsWith("URL") ? "url" : "text"}
                          {...props}
                        />
                      )}
                    </label>
                  );
                })}
                <button
                  className="inline-flex items-center gap-2 text-danger"
                  onClick={() =>
                    update({ [key]: items.filter((_, i) => i !== index) })
                  }
                >
                  <Trash2 size={15} />
                  Remove entry
                </button>
              </div>
            ))}
          </div>
        );
      })}
    </fieldset>
  );
});

export default ProfileSections;
