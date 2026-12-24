"use client";
import { ModuleChannels } from "@/components/notifications/ModuleChannels";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useDashboardItem } from "@/hooks/useDashboardItem";
import ProfileHeader from "./components/ProfileHeader";
import { HeartPulse, Plus, X, Trash2, FileText, ImageIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import Toast, { type ToastType } from "@/components/ui/Toast";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import ImageCropper from "@/components/ui/ImageCropper";
import ImagePreview from "@/components/ui/ImagePreview";
import DocPreview from "@/components/ui/DocPreview";
import { AdminModuleSkeleton } from "@/components/ui/Skeletons";

// Sub-components
import AlertsBanner from "./components/AlertsBanner";
import ProfileCard from "./components/ProfileCard";
import ProfileFormModal from "./components/ProfileFormModal";
import SubFormModal from "./components/SubFormModal";
import HealthProfileToolbar from "./components/HealthProfileToolbar";
import OverviewTab from "./components/OverviewTab";
import MedicationsTab from "./components/MedicationsTab";
import MedicationFormModal from "./components/MedicationFormModal";
import VaccinationsTab from "./components/VaccinationsTab";
import VisitsTab from "./components/VisitsTab";
import LabResultsTab from "./components/LabResultsTab";
import BodyStatsTab from "./components/BodyStatsTab";
import DocumentsTab from "./components/DocumentsTab";

// Types, constants, helpers
import type {
  HealthProfile,
  HealthPayload,
  DetailTab,
  Condition,
  ConditionStatus,
  Medication,
  Vaccination,
  Visit,
  VisitType,
  LabResult,
  LabStatus,
  Measurement,
  HealthDocument,
  DocType,
  BillAttachment,
} from "./components/types";
import {
  CONDITION_STATUS_CONFIG,
  VISIT_TYPE_CONFIG,
  LAB_STATUS_CONFIG,
  DOC_TYPE_CONFIG,
  INPUT_CLASSES,
  LABEL_CLASSES,
} from "./components/constants";
import {
  formatDateInput,
  getTodayDateInput,
  toISODate,
  calculateNextDueDate,
  createVaccinationRepeatDraft,
  uuid,
  emptyPayload,
} from "./components/helpers";
import {
  filterHealthProfiles,
  getHealthAlerts,
  getHealthFilterOptions,
  type HealthListFilter,
} from "./components/selectors";

function parseVaccinationOffsets(text: string) {
  const days = text
    .split(",")
    .map((day) => day.trim())
    .filter(Boolean);
  if (
    !days.length ||
    days.length > 10 ||
    days.some((day) => !/^\d+$/.test(day) || Number(day) > 3650)
  )
    return undefined;
  return [...new Set(days.map(Number))];
}

// ─── Shared form styling ─────────────────────────────────────────────────────

const inputCls = INPUT_CLASSES;
const labelCls = LABEL_CLASSES;

// ─── Component ───────────────────────────────────────────────────────────────

export default function HealthAdminView() {
  const [profiles, setProfiles] = useState<HealthProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Profile form
  const [showProfileForm, setShowProfileForm] = useState(false);
  const [editingProfile, setEditingProfile] = useState<HealthProfile | null>(
    null,
  );
  const [formData, setFormData] = useState<HealthPayload>(emptyPayload());
  const [allergyInput, setAllergyInput] = useState("");
  const [cropUrl, setCropUrl] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<{
    src: string;
    name: string;
  } | null>(null);
  const [previewDoc, setPreviewDoc] = useState<{
    src: string;
    contentType: string;
    filename: string;
    size?: number;
  } | null>(null);

  // Detail view
  const [selectedProfile, setSelectedProfile] = useState<HealthProfile | null>(
    null,
  );
  const [activeTab, setActiveTab] = useState<DetailTab>("overview");
  useDashboardItem(profiles, (profile) => {
    const tab = new URLSearchParams(window.location.search).get("tab");
    setSelectedProfile(profile);
    setActiveTab(
      tab === "vaccinations" || tab === "medications" || tab === "visits"
        ? tab
        : "overview",
    );
  });
  const [listFilter, setListFilter] = useState<HealthListFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearchQuery = useDeferredValue(searchQuery);

  // Sub-form states
  const [showSubForm, setShowSubForm] = useState<string | null>(null);
  const [conditionForm, setConditionForm] = useState<Partial<Condition>>({});
  const [editingCondition, setEditingCondition] = useState<Condition | null>(
    null,
  );
  const [editingMedication, setEditingMedication] = useState<Medication | null>(
    null,
  );
  const [vaccinationForm, setVaccinationForm] = useState<Partial<Vaccination>>(
    {},
  );
  const [offsetDraft, setOffsetDraft] = useState<string>();
  const offsetInput = useRef<HTMLInputElement>(null);
  const vaccineReminders =
    vaccinationForm.reminder_enabled ??
    (vaccinationForm.next_due ? true : undefined);
  const offsetText =
    offsetDraft ??
    (vaccinationForm.reminder_offsets_days ?? [30, 7, 1]).join(", ");
  const vaccineOffsets = vaccineReminders
    ? parseVaccinationOffsets(offsetText)
    : undefined;
  const [editingVaccination, setEditingVaccination] =
    useState<Vaccination | null>(null);
  const [repeatingVaccination, setRepeatingVaccination] = useState(false);
  const [repeatSourceVaccination, setRepeatSourceVaccination] =
    useState<Vaccination | null>(null);
  const [vaccinationTargetProfileIds, setVaccinationTargetProfileIds] =
    useState<string[]>([]);
  const [visitForm, setVisitForm] = useState<Partial<Visit>>({});
  const [editingVisit, setEditingVisit] = useState<Visit | null>(null);
  const [labForm, setLabForm] = useState<Partial<LabResult>>({});
  const [editingLab, setEditingLab] = useState<LabResult | null>(null);
  const [measurementForm, setMeasurementForm] = useState<Partial<Measurement>>(
    {},
  );
  const [editingMeasurement, setEditingMeasurement] =
    useState<Measurement | null>(null);
  const [docForm, setDocForm] = useState<Partial<HealthDocument>>({});
  const [editingDoc, setEditingDoc] = useState<HealthDocument | null>(null);

  // UI
  const [toast, setToast] = useState<{
    message: string;
    type: ToastType;
    visible: boolean;
  }>({ message: "", type: "success", visible: false });
  const [confirmDelete, setConfirmDelete] = useState<{
    open: boolean;
    id: string;
    name: string;
  }>({ open: false, id: "", name: "" });
  const [deletingRecordId, setDeletingRecordId] = useState<string | null>(null);

  const showToast = useCallback(
    (message: string, type: ToastType = "success") => {
      setToast({ message, type, visible: true });
    },
    [],
  );

  // ─── API ─────────────────────────────────────────────────────────────────

  const fetchProfiles = useCallback(async () => {
    try {
      const r = await fetch(
        "/api/content?module_type=health_profile&view=compact",
      );
      if (!r.ok) throw new Error("Failed to load profiles");
      const { data }: { data: HealthProfile[] } = await r.json();
      setProfiles(data);
      setSelectedProfile(
        (current) =>
          current &&
          (data.find((profile) => profile._id === current._id) ?? null),
      );
    } catch {
      showToast("Failed to load health profiles", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchProfiles();
  }, [fetchProfiles]);

  const handleProfilePicUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast("Only images are allowed for profile pictures", "error");
      return;
    }
    try {
      const url = URL.createObjectURL(file);
      setCropUrl(url);
    } catch (err) {
      console.error("Blob generation failed", err);
      showToast("Failed to process image", "error");
    }
  };

  const handleCropComplete = (base64Data: string, mimeType: string) => {
    setFormData((f) => ({
      ...f,
      cover_position: undefined,
      profile_pic: { data: base64Data, content_type: mimeType },
    }));
    closeCropper();
  };

  const closeCropper = () => {
    if (cropUrl) URL.revokeObjectURL(cropUrl);
    setCropUrl(null);
  };

  const saveProfile = async () => {
    if (!formData.name.trim()) {
      showToast("Name is required", "error");
      return;
    }
    setSaving(true);
    try {
      if (editingProfile) {
        const keepProfilePhoto =
          formData.profile_pic && !formData.profile_pic.data;
        const response = await fetch(`/api/content/${editingProfile._id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ payload: formData, keepProfilePhoto }),
        });
        if (!response.ok) throw new Error("Profile update failed");
        showToast("Profile updated");
      } else {
        const response = await fetch("/api/content", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            module_type: "health_profile",
            is_public: false,
            payload: formData,
          }),
        });
        if (!response.ok) throw new Error("Profile creation failed");
        showToast("Profile added");
      }
      setShowProfileForm(false);
      setEditingProfile(null);
      setFormData(emptyPayload());
      await fetchProfiles();
    } catch {
      showToast("Failed to save profile", "error");
    } finally {
      setSaving(false);
    }
  };

  const deleteProfile = async (id: string) => {
    try {
      await fetch(`/api/content/${id}`, { method: "DELETE" });
      showToast("Profile deleted");
      if (selectedProfile?._id === id) setSelectedProfile(null);
      await fetchProfiles();
    } catch {
      showToast("Failed to delete profile", "error");
    }
  };

  const patchProfile = async (
    profile: HealthProfile,
    payloadPatch: Partial<HealthPayload>,
  ) => {
    const response = await fetch(`/api/content/${profile._id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payload: payloadPatch }),
    });
    if (!response.ok) throw new Error("Failed to update health profile");
  };

  const updatePayload = async (
    profile: HealthProfile,
    payloadPatch: Partial<HealthPayload>,
  ) => {
    await patchProfile(profile, payloadPatch);
    await fetchProfiles();
  };

  // ─── Sub-record CRUD helpers ─────────────────────────────────────────────

  const saveSubRecord = async <T extends { id: string }>(
    field: keyof HealthPayload,
    record: T,
    editingRecord: T | null,
  ) => {
    if (!selectedProfile || saving) return;
    setSaving(true);
    const arr = [...((selectedProfile.payload[field] as unknown as T[]) || [])];
    const idx = arr.findIndex((r) => r.id === record.id);
    if (idx >= 0) arr[idx] = record;
    else arr.push(record);
    try {
      await updatePayload(selectedProfile, {
        [field]: arr,
      });
      showToast(editingRecord ? "Updated" : "Added");
      setShowSubForm(null);
    } catch {
      showToast("Failed to update", "error");
    } finally {
      setSaving(false);
    }
  };

  const deleteSubRecord = async (field: keyof HealthPayload, id: string) => {
    if (!selectedProfile || saving) return;
    setSaving(true);
    setDeletingRecordId(id);
    const arr = (
      (selectedProfile.payload[field] as Array<{ id: string }>) || []
    ).filter((r) => r.id !== id);
    try {
      await updatePayload(selectedProfile, {
        [field]: arr,
      });
      showToast("Deleted");
    } catch {
      showToast("Failed to update", "error");
    } finally {
      setDeletingRecordId(null);
      setSaving(false);
    }
  };

  // ─── Conditions ──────────────────────────────────────────────────────────

  const openConditionForm = (c?: Condition) => {
    if (c) {
      setEditingCondition(c);
      setConditionForm({
        ...c,
        diagnosed_date: formatDateInput(c.diagnosed_date),
      });
    } else {
      setEditingCondition(null);
      setConditionForm({ status: "active" });
    }
    setShowSubForm("condition");
  };

  const saveCondition = async () => {
    if (!conditionForm.name?.trim()) {
      showToast("Name is required", "error");
      return;
    }
    const record: Condition = {
      id: editingCondition?.id || uuid(),
      name: conditionForm.name || "",
      diagnosed_date: conditionForm.diagnosed_date
        ? toISODate(conditionForm.diagnosed_date)
        : undefined,
      status: (conditionForm.status as ConditionStatus) || "active",
      notes: conditionForm.notes || undefined,
    };
    await saveSubRecord("conditions", record, editingCondition);
  };

  // ─── Medications ─────────────────────────────────────────────────────────

  const openMedicationForm = (m?: Medication) => {
    setEditingMedication(m || null);
    setShowSubForm("medication");
  };

  const saveMedication = async (formData: Medication) => {
    const record: Medication = {
      ...formData,
      id: editingMedication?.id || uuid(),
      start_date: formData.start_date
        ? toISODate(formData.start_date)
        : undefined,
      end_date: formData.end_date ? toISODate(formData.end_date) : undefined,
      refill_date: formData.refill_date
        ? toISODate(formData.refill_date)
        : undefined,
    };
    await saveSubRecord("medications", record, editingMedication);
  };

  // ─── Vaccinations ────────────────────────────────────────────────────────

  const openVaccinationForm = (v?: Vaccination) => {
    setOffsetDraft(undefined);
    setRepeatingVaccination(false);
    setRepeatSourceVaccination(null);
    setVaccinationTargetProfileIds([]);
    if (v) {
      setEditingVaccination(v);
      setVaccinationForm({
        ...v,
        date_administered: formatDateInput(v.date_administered),
        next_due: formatDateInput(v.next_due),
      });
    } else {
      setEditingVaccination(null);
      setVaccinationForm({
        date_administered: getTodayDateInput(),
      });
    }
    setShowSubForm("vaccination");
  };

  const openVaccinationRepeatForm = (vaccination: Vaccination) => {
    setOffsetDraft(undefined);
    setEditingVaccination(null);
    setRepeatingVaccination(true);
    setRepeatSourceVaccination(vaccination);
    setVaccinationTargetProfileIds([]);
    setVaccinationForm({
      ...createVaccinationRepeatDraft(vaccination),
      date_administered: getTodayDateInput(),
      next_due: vaccination.repeat_interval_months
        ? calculateNextDueDate(
            getTodayDateInput(),
            vaccination.repeat_interval_months,
          )
        : "",
    });
    setShowSubForm("vaccination");
  };

  const saveVaccination = async () => {
    if (!vaccinationForm.name?.trim()) {
      showToast("Vaccine name is required", "error");
      return;
    }
    if (!selectedProfile || saving) return;
    if (vaccineReminders && !vaccineOffsets) {
      offsetInput.current?.focus();
      return;
    }
    const campaignId = vaccinationTargetProfileIds.length ? uuid() : undefined;
    const record: Vaccination = {
      id: editingVaccination?.id || uuid(),
      name: vaccinationForm.name || "",
      date_administered: toISODate(
        vaccinationForm.date_administered || getTodayDateInput(),
      ),
      next_due: vaccinationForm.next_due
        ? toISODate(vaccinationForm.next_due)
        : undefined,
      provider: vaccinationForm.provider || undefined,
      batch_number: vaccinationForm.batch_number || undefined,
      notes: vaccinationForm.notes || undefined,
      dose_label: vaccinationForm.dose_label || undefined,
      repeat_interval_months: vaccinationForm.repeat_interval_months,
      reminder_enabled: vaccineReminders,
      reminder_offsets_days: vaccineOffsets,
      attachments: vaccinationForm.attachments || [],
      series_id:
        repeatSourceVaccination?.series_id ||
        (repeatingVaccination ? uuid() : vaccinationForm.series_id),
      campaign_id: campaignId,
    };
    const targets = [
      selectedProfile,
      ...profiles.filter((profile) =>
        vaccinationTargetProfileIds.includes(profile._id),
      ),
    ];
    setSaving(true);
    try {
      await Promise.all(
        targets.map(async (profile, index) => {
          const matchingPrevious =
            profile._id === selectedProfile._id
              ? repeatSourceVaccination
              : profile.payload.vaccinations.find(
                  (vaccination) =>
                    vaccination.name.trim().toLowerCase() ===
                      record.name.trim().toLowerCase() &&
                    Boolean(vaccination.next_due),
                );
          const profileRecord: Vaccination = {
            ...record,
            id: index === 0 ? record.id : uuid(),
            series_id:
              matchingPrevious?.series_id || record.series_id || uuid(),
          };
          const vaccinations = editingVaccination
            ? profile.payload.vaccinations.map((vaccination) =>
                vaccination.id === editingVaccination.id
                  ? profileRecord
                  : vaccination,
              )
            : [
                ...profile.payload.vaccinations.map((vaccination) =>
                  vaccination.id === matchingPrevious?.id
                    ? { ...vaccination, next_due: undefined }
                    : vaccination,
                ),
                profileRecord,
              ];
          const response = await fetch(`/api/content/${profile._id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              payload: { vaccinations },
            }),
          });
          if (!response.ok) throw new Error("Failed to save vaccination");
        }),
      );
      await fetchProfiles();
      showToast(
        targets.length === 1
          ? repeatingVaccination
            ? "Repeat recorded in history"
            : "Vaccination added"
          : `Vaccination recorded for ${targets.length} profiles`,
      );
      setShowSubForm(null);
    } catch {
      showToast("Failed to save vaccination", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleVaccinationFilesChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const files = Array.from(e.target.files || []);
    const attachments: BillAttachment[] = [
      ...(vaccinationForm.attachments || []),
    ];
    for (const file of files) {
      if (
        file.size > 5 * 1024 * 1024 ||
        !(file.type === "application/pdf" || file.type.startsWith("image/"))
      ) {
        showToast("Certificates must be images or PDFs under 5 MB", "error");
        continue;
      }
      try {
        const raw = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        attachments.push({
          id: uuid(),
          filename: file.name,
          content_type: file.type,
          data: raw.split(",")[1] || "",
          size: file.size,
          uploaded_at: new Date().toISOString(),
        });
      } catch {
        showToast(`Could not read ${file.name}`, "error");
      }
    }
    setVaccinationForm((form) => ({ ...form, attachments }));
    e.target.value = "";
  };

  const removeVaccinationAttachment = (id: string) => {
    setVaccinationForm((form) => ({
      ...form,
      attachments: (form.attachments || []).filter(
        (attachment) => attachment.id !== id,
      ),
    }));
  };

  // ─── Visits ──────────────────────────────────────────────────────────────

  const openVisitForm = (v?: Visit) => {
    if (v) {
      setEditingVisit(v);
      setVisitForm({ ...v, date: formatDateInput(v.date) });
    } else {
      setEditingVisit(null);
      setVisitForm({
        type: "checkup",
        currency: "INR",
        date: getTodayDateInput(),
      });
    }
    setShowSubForm("visit");
  };

  const saveVisit = async () => {
    if (!visitForm.date) {
      showToast("Date is required", "error");
      return;
    }
    const record: Visit = {
      id: editingVisit?.id || uuid(),
      date: toISODate(visitForm.date || getTodayDateInput()),
      type: (visitForm.type as VisitType) || "checkup",
      doctor: visitForm.doctor || undefined,
      facility: visitForm.facility || undefined,
      diagnosis: visitForm.diagnosis || undefined,
      prescription: visitForm.prescription || undefined,
      cost: visitForm.cost ? Number(visitForm.cost) : undefined,
      currency: visitForm.currency || "INR",
      notes: visitForm.notes || undefined,
    };
    await saveSubRecord("visits", record, editingVisit);
  };

  // ─── Lab Results ─────────────────────────────────────────────────────────

  const openLabForm = (l?: LabResult) => {
    if (l) {
      setEditingLab(l);
      setLabForm({ ...l, date: formatDateInput(l.date) });
    } else {
      setEditingLab(null);
      setLabForm({
        status: "normal",
        date: getTodayDateInput(),
      });
    }
    setShowSubForm("lab");
  };

  const saveLabResult = async () => {
    if (!labForm.test_name?.trim() || !labForm.value?.trim()) {
      showToast("Test name and value are required", "error");
      return;
    }
    const record: LabResult = {
      id: editingLab?.id || uuid(),
      date: toISODate(labForm.date || getTodayDateInput()),
      test_name: labForm.test_name || "",
      value: labForm.value || "",
      unit: labForm.unit || undefined,
      reference_range: labForm.reference_range || undefined,
      status: (labForm.status as LabStatus) || "normal",
      notes: labForm.notes || undefined,
    };
    await saveSubRecord("lab_results", record, editingLab);
  };

  // ─── Measurements ────────────────────────────────────────────────────────

  const openMeasurementForm = (m?: Measurement) => {
    if (m) {
      setEditingMeasurement(m);
      setMeasurementForm({ ...m, date: formatDateInput(m.date) });
    } else {
      setEditingMeasurement(null);
      setMeasurementForm({ date: getTodayDateInput() });
    }
    setShowSubForm("measurement");
  };

  const saveMeasurement = async () => {
    if (!measurementForm.height_cm && !measurementForm.weight_kg) {
      showToast("At least height or weight is required", "error");
      return;
    }
    const record: Measurement = {
      id: editingMeasurement?.id || uuid(),
      date: toISODate(measurementForm.date || getTodayDateInput()),
      height_cm: measurementForm.height_cm
        ? Number(measurementForm.height_cm)
        : undefined,
      weight_kg: measurementForm.weight_kg
        ? Number(measurementForm.weight_kg)
        : undefined,
      notes: measurementForm.notes || undefined,
    };
    await saveSubRecord("measurements", record, editingMeasurement);
  };

  // ─── Documents ───────────────────────────────────────────────────────────

  const openDocForm = (doc?: HealthDocument) => {
    if (doc) {
      setEditingDoc(doc);
      setDocForm({ ...doc, date: formatDateInput(doc.date) });
    } else {
      setEditingDoc(null);
      setDocForm({ type: "other", attachments: [] });
    }
    setShowSubForm("document");
  };

  const saveDocument = async () => {
    if (!docForm.title?.trim()) {
      showToast("Title is required", "error");
      return;
    }
    const record: HealthDocument = {
      id: editingDoc?.id || uuid(),
      type: (docForm.type as DocType) || "other",
      title: docForm.title || "",
      date: docForm.date ? toISODate(docForm.date) : undefined,
      notes: docForm.notes || undefined,
      attachments: docForm.attachments || [],
    };
    await saveSubRecord("documents", record, editingDoc);
  };

  const handleDocFilesChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const files = Array.from(e.target.files || []);
    const newAttachments: BillAttachment[] = [...(docForm.attachments || [])];
    for (const file of files) {
      if (file.size > 5 * 1024 * 1024) continue;
      try {
        const raw = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        const data = raw.split(",")[1];
        newAttachments.push({
          id: uuid(),
          filename: file.name,
          content_type: file.type,
          data,
          size: file.size,
          uploaded_at: new Date().toISOString(),
        });
      } catch (err) {
        console.error("Failed to read file", err);
      }
    }
    setDocForm((f) => ({ ...f, attachments: newAttachments }));
    e.target.value = "";
  };

  const removeDocAttachment = (id: string) => {
    setDocForm((f) => ({
      ...f,
      attachments: (f.attachments || []).filter((a) => a.id !== id),
    }));
  };

  // ─── Computed ────────────────────────────────────────────────────────────

  const allVaccineNames = useMemo(() => {
    const names = new Set<string>();
    for (const prof of profiles) {
      for (const vac of prof.payload.vaccinations || []) {
        if (vac.name.trim()) names.add(vac.name.trim());
      }
    }
    return Array.from(names).sort();
  }, [profiles]);

  const profileAlerts = useMemo(() => {
    return getHealthAlerts(profiles);
  }, [profiles]);

  const filterOptions = useMemo(
    () => getHealthFilterOptions(profiles),
    [profiles],
  );

  const visibleProfiles = useMemo(
    () => filterHealthProfiles(profiles, listFilter, deferredSearchQuery),
    [deferredSearchQuery, listFilter, profiles],
  );

  // ─── Form helpers ────────────────────────────────────────────────────────

  const openAddProfile = () => {
    setEditingProfile(null);
    setFormData(emptyPayload());
    setAllergyInput("");
    setSearchQuery("");
    setShowProfileForm(true);
  };

  const openEditProfile = (p: HealthProfile) => {
    setEditingProfile(p);
    setFormData({ ...p.payload });
    setAllergyInput("");
    setShowProfileForm(true);
  };

  // ─── Sub-form Modal renderer ─────────────────────────────────────────────

  function renderModal(
    title: string,
    formKey: string,
    onSave: () => Promise<void>,
    children: React.ReactNode,
  ) {
    return (
      <SubFormModal
        open={showSubForm === formKey}
        onClose={() => setShowSubForm(null)}
        title={title}
        onSave={onSave}
        saving={saving}
      >
        {children}
      </SubFormModal>
    );
  }

  // ─── Render: Loading ─────────────────────────────────────────────────────

  if (loading) return <AdminModuleSkeleton />;

  // ─── Render: Detail View ─────────────────────────────────────────────────

  if (selectedProfile) {
    const p = selectedProfile.payload;
    const openRecord = (tab: DetailTab, id?: string) => {
      setActiveTab(tab);
      const matches = (record: { id: string }) => record.id === id;
      switch (tab) {
        case "overview":
          return openConditionForm(p.conditions.find(matches));
        case "medications":
          return openMedicationForm(p.medications.find(matches));
        case "vaccinations":
          return openVaccinationForm(p.vaccinations.find(matches));
        case "visits":
          return openVisitForm(p.visits.find(matches));
        case "lab_results":
          return openLabForm(p.lab_results.find(matches));
        case "body_stats":
          return openMeasurementForm(p.measurements.find(matches));
        case "documents":
          return openDocForm(p.documents.find(matches));
      }
    };
    return (
      <div className="animate-fade-in-up space-y-6">
        <ProfileHeader
          profile={selectedProfile}
          activeTab={activeTab}
          onTab={setActiveTab}
          onBack={() => {
            setSelectedProfile(null);
            setShowSubForm(null);
            setActiveTab("overview");
          }}
          onPreview={(src) => setPreviewImage({ src, name: p.name })}
          onEdit={() => openEditProfile(selectedProfile)}
          onDelete={() =>
            setConfirmDelete({
              open: true,
              id: selectedProfile._id,
              name: p.name,
            })
          }
          onAdd={openRecord}
        />

        {/* Tab Contents */}
        {activeTab === "overview" && (
          <OverviewTab
            onRecord={openRecord}
            onTab={setActiveTab}
            profile={selectedProfile}
            onAddCondition={() => openConditionForm()}
            onEditCondition={openConditionForm}
            onDeleteCondition={(id) => deleteSubRecord("conditions", id)}
          />
        )}

        {activeTab === "medications" && (
          <MedicationsTab
            payload={p}
            onAdd={() => openMedicationForm()}
            onEdit={openMedicationForm}
            onDelete={(id) => deleteSubRecord("medications", id)}
            renderModal={
              <MedicationFormModal
                key={
                  showSubForm === "medication"
                    ? editingMedication?.id || "new"
                    : "closed"
                }
                open={showSubForm === "medication"}
                onClose={() => setShowSubForm(null)}
                onSave={saveMedication}
                initialData={
                  editingMedication
                    ? {
                        ...editingMedication,
                        start_date: formatDateInput(
                          editingMedication.start_date,
                        ),
                        end_date: formatDateInput(editingMedication.end_date),
                        refill_date: formatDateInput(
                          editingMedication.refill_date,
                        ),
                      }
                    : null
                }
                saving={saving}
              />
            }
          />
        )}

        {activeTab === "vaccinations" && (
          <VaccinationsTab
            payload={p}
            onAdd={() => openVaccinationForm()}
            onEdit={openVaccinationForm}
            onRepeat={openVaccinationRepeatForm}
            onDelete={(id) => deleteSubRecord("vaccinations", id)}
            deletingId={deletingRecordId}
            renderModal={renderModal(
              repeatingVaccination
                ? "Mark vaccination repeat done"
                : `${editingVaccination ? "Edit" : "Add"} Vaccination`,
              "vaccination",
              saveVaccination,
              <>
                <div>
                  <label htmlFor="vaccine-name" className={labelCls}>
                    Vaccine Name *
                  </label>
                  <input
                    id="vaccine-name"
                    type="text"
                    list="vaccine-name-suggestions"
                    value={vaccinationForm.name || ""}
                    onChange={(e) =>
                      setVaccinationForm((f) => ({
                        ...f,
                        name: e.target.value,
                      }))
                    }
                    placeholder="e.g., COVID-19 Booster"
                    className={inputCls}
                  />
                  <datalist id="vaccine-name-suggestions">
                    {allVaccineNames.map((n) => (
                      <option key={n} value={n} />
                    ))}
                  </datalist>
                  {!editingVaccination && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {[
                        "Rabies",
                        "Influenza",
                        "COVID-19 Booster",
                        "Tetanus",
                      ].map((name) => (
                        <button
                          key={name}
                          type="button"
                          onClick={() =>
                            setVaccinationForm((form) => ({ ...form, name }))
                          }
                          className="rounded-full border border-zinc-700 px-2.5 py-1 text-xs font-semibold text-zinc-400 hover:border-accent hover:text-zinc-200"
                        >
                          {name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="vaccine-date-administered"
                      className={labelCls}
                    >
                      Date Administered *
                    </label>
                    <input
                      id="vaccine-date-administered"
                      type="date"
                      value={vaccinationForm.date_administered || ""}
                      onChange={(e) =>
                        setVaccinationForm((f) => ({
                          ...f,
                          date_administered: e.target.value,
                        }))
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="vaccine-next-due" className={labelCls}>
                      Next due
                    </label>
                    <input
                      id="vaccine-next-due"
                      type="date"
                      value={vaccinationForm.next_due || ""}
                      onChange={(e) =>
                        setVaccinationForm((f) => ({
                          ...f,
                          next_due: e.target.value,
                        }))
                      }
                      className={inputCls}
                    />
                  </div>
                </div>
                <fieldset className="rounded-xl border border-zinc-800 bg-zinc-950/30 p-3">
                  <legend className="px-1 text-xs font-semibold text-zinc-300">
                    Repeat schedule
                  </legend>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {([undefined, 1, 3, 6, 12] as const).map((months) => {
                      const active =
                        vaccinationForm.repeat_interval_months === months;
                      const label = months ? `${months}m` : "No repeat";
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() =>
                            setVaccinationForm((form) => ({
                              ...form,
                              repeat_interval_months: months,
                              next_due: months
                                ? calculateNextDueDate(
                                    form.date_administered ||
                                      getTodayDateInput(),
                                    months,
                                  )
                                : "",
                            }))
                          }
                          className={cn(
                            "min-h-11 rounded-xl border px-3 text-xs font-semibold transition-colors",
                            active
                              ? "border-accent bg-accent/10 text-accent"
                              : "border-zinc-700 text-zinc-400 hover:bg-zinc-800",
                          )}
                        >
                          {label}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() =>
                        setVaccinationForm((form) => ({
                          ...form,
                          repeat_interval_months: undefined,
                        }))
                      }
                      className={cn(
                        "min-h-11 rounded-xl border px-3 text-xs font-semibold transition-colors",
                        vaccinationForm.next_due &&
                          !vaccinationForm.repeat_interval_months
                          ? "border-accent bg-accent/10 text-accent"
                          : "border-zinc-700 text-zinc-400 hover:bg-zinc-800",
                      )}
                    >
                      Custom date
                    </button>
                  </div>
                  <p className="mt-2 text-xs text-zinc-500">
                    Choose an interval to calculate the date, or use Custom date
                    for exceptions. Schedules are personal records, not medical
                    guidance.
                  </p>
                </fieldset>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Provider</label>
                    <input
                      type="text"
                      value={vaccinationForm.provider || ""}
                      onChange={(e) =>
                        setVaccinationForm((f) => ({
                          ...f,
                          provider: e.target.value,
                        }))
                      }
                      placeholder="Hospital / clinic"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Batch Number</label>
                    <input
                      type="text"
                      value={vaccinationForm.batch_number || ""}
                      onChange={(e) =>
                        setVaccinationForm((f) => ({
                          ...f,
                          batch_number: e.target.value,
                        }))
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Dose label</label>
                    <input
                      type="text"
                      value={vaccinationForm.dose_label || ""}
                      onChange={(e) =>
                        setVaccinationForm((form) => ({
                          ...form,
                          dose_label: e.target.value,
                        }))
                      }
                      placeholder="e.g., Booster, dose 2"
                      className={inputCls}
                    />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Notes</label>
                  <textarea
                    value={vaccinationForm.notes || ""}
                    onChange={(e) =>
                      setVaccinationForm((f) => ({
                        ...f,
                        notes: e.target.value,
                      }))
                    }
                    rows={2}
                    className={cn(inputCls, "resize-none")}
                  />
                </div>
                <fieldset className="rounded-xl border border-zinc-800 bg-zinc-950/30 p-3">
                  <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm font-medium text-zinc-300">
                    Vaccine reminders
                    <input
                      type="checkbox"
                      checked={Boolean(vaccineReminders)}
                      onChange={(e) =>
                        setVaccinationForm((form) => ({
                          ...form,
                          reminder_enabled: e.target.checked,
                        }))
                      }
                      className="size-4 accent-accent"
                    />
                  </label>
                  {vaccineReminders && (
                    <div className="mt-2">
                      <label
                        htmlFor="vaccine-offsets"
                        className="text-xs text-zinc-500"
                      >
                        Days before due, comma separated
                      </label>
                      <input
                        ref={offsetInput}
                        id="vaccine-offsets"
                        type="text"
                        value={offsetText}
                        aria-invalid={!vaccineOffsets}
                        aria-describedby={
                          !vaccineOffsets ? "vaccine-offsets-error" : undefined
                        }
                        onChange={(e) => setOffsetDraft(e.target.value)}
                        className={cn(inputCls, "mt-1")}
                      />
                      {!vaccineOffsets && (
                        <p
                          id="vaccine-offsets-error"
                          role="alert"
                          className="mt-1 text-xs text-danger"
                        >
                          Enter 1 to 10 whole numbers from 0 to 3650. Use 0 for
                          the due date.
                        </p>
                      )}
                    </div>
                  )}
                  <ModuleChannels source="health_profile" />
                </fieldset>
                {!editingVaccination && (
                  <fieldset className="rounded-xl border border-zinc-800 bg-zinc-950/30 p-3">
                    <legend className="px-1 text-xs font-semibold text-zinc-300">
                      Also administered to
                    </legend>
                    <p className="mt-1 text-xs text-zinc-500">
                      Shared details are copied into separate health records.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {profiles
                        .filter(
                          (profile) => profile._id !== selectedProfile._id,
                        )
                        .sort(
                          (a, b) =>
                            Number(b.payload.type === "pet") -
                            Number(a.payload.type === "pet"),
                        )
                        .map((profile) => {
                          const selected = vaccinationTargetProfileIds.includes(
                            profile._id,
                          );
                          return (
                            <button
                              key={profile._id}
                              type="button"
                              aria-pressed={selected}
                              onClick={() =>
                                setVaccinationTargetProfileIds((ids) =>
                                  selected
                                    ? ids.filter((id) => id !== profile._id)
                                    : [...ids, profile._id],
                                )
                              }
                              className={cn(
                                "min-h-11 rounded-xl border px-3 text-xs font-semibold transition-colors",
                                selected
                                  ? "border-accent bg-accent/10 text-accent"
                                  : "border-zinc-700 text-zinc-400 hover:bg-zinc-800",
                              )}
                            >
                              {profile.payload.name}
                              {profile.payload.type === "pet" ? " · pet" : ""}
                            </button>
                          );
                        })}
                    </div>
                  </fieldset>
                )}
                <div>
                  <label className={labelCls}>
                    Certificate or vaccination card
                  </label>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    multiple
                    onChange={handleVaccinationFilesChange}
                    className="block w-full text-xs text-zinc-400 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-800 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-zinc-200 hover:file:bg-zinc-700"
                  />
                  {!!vaccinationForm.attachments?.length && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {vaccinationForm.attachments.map((attachment) => (
                        <button
                          key={attachment.id}
                          type="button"
                          aria-label={`Remove ${attachment.filename}`}
                          onClick={() =>
                            removeVaccinationAttachment(attachment.id)
                          }
                          className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-zinc-800 px-2 text-xs text-zinc-300 hover:bg-danger/10 hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        >
                          <FileText className="size-3.5" aria-hidden="true" />{" "}
                          {attachment.filename}{" "}
                          <X className="size-3" aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>,
            )}
          />
        )}

        {activeTab === "visits" && (
          <VisitsTab
            payload={p}
            onAdd={() => openVisitForm()}
            onEdit={openVisitForm}
            onDelete={(id) => deleteSubRecord("visits", id)}
            renderModal={renderModal(
              `${editingVisit ? "Edit" : "Add"} Visit`,
              "visit",
              saveVisit,
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Date *</label>
                    <input
                      type="date"
                      value={visitForm.date || ""}
                      onChange={(e) =>
                        setVisitForm((f) => ({ ...f, date: e.target.value }))
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Type</label>
                    <select
                      value={visitForm.type || "checkup"}
                      onChange={(e) =>
                        setVisitForm((f) => ({
                          ...f,
                          type: e.target.value as VisitType,
                        }))
                      }
                      className={inputCls}
                    >
                      {Object.entries(VISIT_TYPE_CONFIG).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Doctor</label>
                    <input
                      type="text"
                      value={visitForm.doctor || ""}
                      onChange={(e) =>
                        setVisitForm((f) => ({ ...f, doctor: e.target.value }))
                      }
                      placeholder="Doctor name"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Facility</label>
                    <input
                      type="text"
                      value={visitForm.facility || ""}
                      onChange={(e) =>
                        setVisitForm((f) => ({
                          ...f,
                          facility: e.target.value,
                        }))
                      }
                      placeholder="Hospital / clinic"
                      className={inputCls}
                    />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Diagnosis</label>
                  <input
                    type="text"
                    value={visitForm.diagnosis || ""}
                    onChange={(e) =>
                      setVisitForm((f) => ({ ...f, diagnosis: e.target.value }))
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Prescription</label>
                  <textarea
                    value={visitForm.prescription || ""}
                    onChange={(e) =>
                      setVisitForm((f) => ({
                        ...f,
                        prescription: e.target.value,
                      }))
                    }
                    rows={2}
                    className={cn(inputCls, "resize-none")}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Cost</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={visitForm.cost ?? ""}
                      onChange={(e) =>
                        setVisitForm((f) => ({
                          ...f,
                          cost: e.target.value
                            ? Number(e.target.value)
                            : undefined,
                        }))
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Currency</label>
                    <input
                      type="text"
                      value={visitForm.currency || "INR"}
                      onChange={(e) =>
                        setVisitForm((f) => ({
                          ...f,
                          currency: e.target.value,
                        }))
                      }
                      maxLength={3}
                      className={inputCls}
                    />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Notes</label>
                  <textarea
                    value={visitForm.notes || ""}
                    onChange={(e) =>
                      setVisitForm((f) => ({ ...f, notes: e.target.value }))
                    }
                    rows={2}
                    className={cn(inputCls, "resize-none")}
                  />
                </div>
              </>,
            )}
          />
        )}

        {activeTab === "lab_results" && (
          <LabResultsTab
            payload={p}
            onAdd={() => openLabForm()}
            onEdit={openLabForm}
            onDelete={(id) => deleteSubRecord("lab_results", id)}
            renderModal={renderModal(
              `${editingLab ? "Edit" : "Add"} Lab Result`,
              "lab",
              saveLabResult,
              <>
                <div>
                  <label className={labelCls}>Test Name *</label>
                  <input
                    type="text"
                    value={labForm.test_name || ""}
                    onChange={(e) =>
                      setLabForm((f) => ({ ...f, test_name: e.target.value }))
                    }
                    placeholder="e.g., Blood Sugar (Fasting)"
                    className={inputCls}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className={labelCls}>Value *</label>
                    <input
                      type="text"
                      value={labForm.value || ""}
                      onChange={(e) =>
                        setLabForm((f) => ({ ...f, value: e.target.value }))
                      }
                      placeholder="e.g., 95"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Unit</label>
                    <input
                      type="text"
                      value={labForm.unit || ""}
                      onChange={(e) =>
                        setLabForm((f) => ({ ...f, unit: e.target.value }))
                      }
                      placeholder="e.g., mg/dL"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Status</label>
                    <select
                      value={labForm.status || "normal"}
                      onChange={(e) =>
                        setLabForm((f) => ({
                          ...f,
                          status: e.target.value as LabStatus,
                        }))
                      }
                      className={inputCls}
                    >
                      {Object.entries(LAB_STATUS_CONFIG).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Date</label>
                    <input
                      type="date"
                      value={labForm.date || ""}
                      onChange={(e) =>
                        setLabForm((f) => ({ ...f, date: e.target.value }))
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Reference Range</label>
                    <input
                      type="text"
                      value={labForm.reference_range || ""}
                      onChange={(e) =>
                        setLabForm((f) => ({
                          ...f,
                          reference_range: e.target.value,
                        }))
                      }
                      placeholder="e.g., 70-100"
                      className={inputCls}
                    />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Notes</label>
                  <textarea
                    value={labForm.notes || ""}
                    onChange={(e) =>
                      setLabForm((f) => ({ ...f, notes: e.target.value }))
                    }
                    rows={2}
                    className={cn(inputCls, "resize-none")}
                  />
                </div>
              </>,
            )}
          />
        )}

        {activeTab === "body_stats" && (
          <BodyStatsTab
            profileId={selectedProfile._id}
            payload={p}
            onAdd={() => openMeasurementForm()}
            onEdit={openMeasurementForm}
            onDelete={(id) => deleteSubRecord("measurements", id)}
            renderModal={renderModal(
              `${editingMeasurement ? "Edit" : "Add"} Measurement`,
              "measurement",
              saveMeasurement,
              <>
                <div>
                  <label className={labelCls}>Date</label>
                  <input
                    type="date"
                    value={measurementForm.date || ""}
                    onChange={(e) =>
                      setMeasurementForm((f) => ({
                        ...f,
                        date: e.target.value,
                      }))
                    }
                    className={inputCls}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Height (cm)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={measurementForm.height_cm ?? ""}
                      onChange={(e) =>
                        setMeasurementForm((f) => ({
                          ...f,
                          height_cm: e.target.value
                            ? Number(e.target.value)
                            : undefined,
                        }))
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Weight (kg)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={measurementForm.weight_kg ?? ""}
                      onChange={(e) =>
                        setMeasurementForm((f) => ({
                          ...f,
                          weight_kg: e.target.value
                            ? Number(e.target.value)
                            : undefined,
                        }))
                      }
                      className={inputCls}
                    />
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Notes</label>
                  <textarea
                    value={measurementForm.notes || ""}
                    onChange={(e) =>
                      setMeasurementForm((f) => ({
                        ...f,
                        notes: e.target.value,
                      }))
                    }
                    rows={2}
                    className={cn(inputCls, "resize-none")}
                  />
                </div>
              </>,
            )}
          />
        )}

        {activeTab === "documents" && (
          <DocumentsTab
            payload={p}
            onAdd={() => openDocForm()}
            onEdit={openDocForm}
            onDelete={(id) => deleteSubRecord("documents", id)}
            onPreviewDoc={(src, contentType, filename, size) =>
              setPreviewDoc({ src, contentType, filename, size })
            }
            renderModal={renderModal(
              `${editingDoc ? "Edit" : "Add"} Document`,
              "document",
              saveDocument,
              <>
                <div>
                  <label className={labelCls}>Title *</label>
                  <input
                    type="text"
                    value={docForm.title || ""}
                    onChange={(e) =>
                      setDocForm((f) => ({ ...f, title: e.target.value }))
                    }
                    placeholder="e.g., Blood Test Report"
                    className={inputCls}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Type</label>
                    <select
                      value={docForm.type || "other"}
                      onChange={(e) =>
                        setDocForm((f) => ({
                          ...f,
                          type: e.target.value as DocType,
                        }))
                      }
                      className={inputCls}
                    >
                      {Object.entries(DOC_TYPE_CONFIG).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Date</label>
                    <input
                      type="date"
                      value={docForm.date || ""}
                      onChange={(e) =>
                        setDocForm((f) => ({ ...f, date: e.target.value }))
                      }
                      className={inputCls}
                    />
                  </div>
                </div>
                <div className="space-y-3 pb-2">
                  <div className="flex items-center justify-between">
                    <label className={labelCls}>Attachments</label>
                    <button
                      type="button"
                      onClick={() =>
                        document.getElementById("health-doc-upload")?.click()
                      }
                      className="text-xs font-bold uppercase tracking-wider text-accent hover:text-accent/80 transition-colors"
                    >
                      Add Files
                    </button>
                    <input
                      id="health-doc-upload"
                      type="file"
                      multiple
                      accept="image/*,application/pdf"
                      onChange={handleDocFilesChange}
                      className="hidden"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    {(docForm.attachments || []).map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between gap-3 p-2.5 bg-zinc-900 border border-zinc-800 rounded-xl group hover:border-zinc-700 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-zinc-800 flex items-center justify-center shrink-0 border border-zinc-700/50">
                            {att.content_type === "application/pdf" ? (
                              <FileText className="w-4 h-4 text-danger" />
                            ) : (
                              <ImageIcon className="w-4 h-4 text-accent" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-zinc-300 truncate">
                              {att.filename}
                            </p>
                            <p className="text-xs text-zinc-500 uppercase tracking-widest mt-0.5">
                              {(att.size / 1024).toFixed(0)} KB
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${att.filename}`}
                          onClick={() => removeDocAttachment(att.id)}
                          className="p-1.5 rounded-lg hover:bg-danger/20 text-zinc-500 hover:text-danger transition-all opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                    {(docForm.attachments || []).length === 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          document.getElementById("health-doc-upload")?.click()
                        }
                        className="w-full flex flex-col items-center justify-center py-8 px-4 border-2 border-dashed border-zinc-800 rounded-2xl hover:border-zinc-700 hover:bg-zinc-800/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent transition-all cursor-pointer group"
                      >
                        <div className="w-10 h-10 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                          <Plus
                            className="w-5 h-5 text-zinc-500"
                            aria-hidden="true"
                          />
                        </div>
                        <p className="text-xs text-zinc-400 font-medium">
                          No files attached
                        </p>
                        <p className="text-xs text-zinc-500 uppercase tracking-widest mt-1">
                          Drop images or PDFs here
                        </p>
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className={labelCls}>Notes</label>
                  <textarea
                    value={docForm.notes || ""}
                    onChange={(e) =>
                      setDocForm((f) => ({ ...f, notes: e.target.value }))
                    }
                    rows={2}
                    className={cn(inputCls, "resize-none")}
                  />
                </div>
              </>,
            )}
          />
        )}

        {/* Condition form modal */}
        {renderModal(
          `${editingCondition ? "Edit" : "Add"} Condition`,
          "condition",
          saveCondition,
          <>
            <div>
              <label className={labelCls}>Condition Name *</label>
              <input
                type="text"
                value={conditionForm.name || ""}
                onChange={(e) =>
                  setConditionForm((f) => ({ ...f, name: e.target.value }))
                }
                placeholder="e.g., Hypertension"
                className={inputCls}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Diagnosed Date</label>
                <input
                  type="date"
                  value={conditionForm.diagnosed_date || ""}
                  onChange={(e) =>
                    setConditionForm((f) => ({
                      ...f,
                      diagnosed_date: e.target.value,
                    }))
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Status</label>
                <select
                  value={conditionForm.status || "active"}
                  onChange={(e) =>
                    setConditionForm((f) => ({
                      ...f,
                      status: e.target.value as ConditionStatus,
                    }))
                  }
                  className={inputCls}
                >
                  {Object.entries(CONDITION_STATUS_CONFIG).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className={labelCls}>Notes</label>
              <textarea
                value={conditionForm.notes || ""}
                onChange={(e) =>
                  setConditionForm((f) => ({ ...f, notes: e.target.value }))
                }
                rows={2}
                className={cn(inputCls, "resize-none")}
              />
            </div>
          </>,
        )}

        <ProfileFormModal
          open={showProfileForm}
          onClose={() => setShowProfileForm(false)}
          editingProfile={editingProfile}
          formData={formData}
          setFormData={setFormData}
          allergyInput={allergyInput}
          setAllergyInput={setAllergyInput}
          saving={saving}
          onSave={saveProfile}
          onProfilePicUpload={handleProfilePicUpload}
        />

        {/* Confirm Delete */}
        <ConfirmDialog
          isOpen={confirmDelete.open}
          title="Delete Profile"
          description={`Are you sure you want to delete "${confirmDelete.name}"? This will remove all health data for this profile.`}
          onConfirm={() => {
            deleteProfile(confirmDelete.id);
            setConfirmDelete({ open: false, id: "", name: "" });
          }}
          onClose={() => setConfirmDelete({ open: false, id: "", name: "" })}
        />
        <Toast
          message={toast.message}
          type={toast.type}
          isVisible={toast.visible}
          onClose={() => setToast((t) => ({ ...t, visible: false }))}
        />

        {cropUrl && (
          <ImageCropper
            imageSrc={cropUrl}
            onClose={closeCropper}
            onCropComplete={handleCropComplete}
          />
        )}

        {previewImage && (
          <ImagePreview
            src={previewImage.src}
            alt={previewImage.name}
            onClose={() => setPreviewImage(null)}
          />
        )}

        {previewDoc && (
          <DocPreview
            src={`data:${previewDoc.contentType};base64,${previewDoc.src}`}
            contentType={previewDoc.contentType}
            filename={previewDoc.filename}
            size={previewDoc.size}
            onClose={() => setPreviewDoc(null)}
          />
        )}
      </div>
    );
  }

  // ─── Render: List View ───────────────────────────────────────────────────

  const groups = [
    {
      label: "My family",
      items: visibleProfiles.filter((p) => p.payload.type !== "pet"),
    },
    {
      label: "Pets",
      items: visibleProfiles.filter((p) => p.payload.type === "pet"),
    },
  ];

  const openProfile = (profile: HealthProfile, tab: DetailTab = "overview") => {
    setSelectedProfile(profile);
    setActiveTab(tab);
  };

  return (
    <div className="animate-fade-in-up space-y-6 sm:space-y-8">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-3xl font-bold tracking-tight text-zinc-50 sm:text-4xl">
          Health
        </h1>
        {profiles.length > 0 && (
          <HealthProfileToolbar
            filterOptions={filterOptions}
            listFilter={listFilter}
            onFilterChange={setListFilter}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            visibleCount={visibleProfiles.length}
            totalCount={profiles.length}
          />
        )}
        <button
          onClick={openAddProfile}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-zinc-50 px-5 text-sm font-semibold text-zinc-950 hover:bg-zinc-200 focus-visible:outline-accent"
        >
          <Plus className="size-4" /> Add profile
        </button>
      </div>

      {profiles.length > 0 && (
        <AlertsBanner
          alerts={profileAlerts}
          onOpen={(alert) => {
            const profile = profiles.find((p) => p._id === alert.profileId);
            if (!profile) return;
            openProfile(profile, alert.kind);
            if (alert.kind === "medications") openMedicationForm(alert.record);
            else openVaccinationForm(alert.record);
          }}
        />
      )}

      {listFilter !== "all" && (
        <button
          className="inline-flex items-center gap-2 rounded-full bg-accent/15 px-4 py-2 text-sm font-medium text-zinc-100 hover:underline"
          onClick={() => setListFilter("all")}
          aria-label="Remove profile filter"
        >
          {filterOptions.find((option) => option.key === listFilter)?.label}
          <X className="size-4" />
        </button>
      )}

      {/* Profile Cards */}
      {profiles.length === 0 ? (
        <div className="bg-zinc-900 border border-dashed border-zinc-800 rounded-2xl p-6 text-center sm:p-16">
          <HeartPulse className="w-10 h-10 text-zinc-700 mx-auto mb-4" />
          <p className="text-zinc-400 font-medium text-lg">
            No health profiles yet
          </p>
          <p className="text-sm text-zinc-600 mt-2">
            Create a profile to start tracking health records
          </p>
        </div>
      ) : (
        groups.map(
          ({ label, items }) =>
            items.length > 0 && (
              <section key={label} aria-label={label}>
                <h2 className="mb-4 flex items-baseline gap-2 text-2xl font-bold tracking-tight text-zinc-50">
                  {label}
                  <span className="text-lg font-normal text-zinc-400">
                    {items.length}
                  </span>
                </h2>
                <div
                  className={cn(
                    "grid gap-4",
                    label === "Pets"
                      ? "grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))]"
                      : "grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))]",
                  )}
                >
                  {items.map((profile) => (
                    <ProfileCard
                      key={profile._id}
                      profile={profile}
                      onClick={() => openProfile(profile)}
                      onAdd={(tab) => {
                        openProfile(profile, tab);
                        if (tab === "vaccinations") openVaccinationForm();
                        if (tab === "medications") openMedicationForm();
                        if (tab === "visits") openVisitForm();
                      }}
                      onSaveCover={async (position) => {
                        await patchProfile(profile, {
                          cover_position: position,
                        });
                        setProfiles((current) =>
                          current.map((item) =>
                            item._id === profile._id
                              ? {
                                  ...item,
                                  payload: {
                                    ...item.payload,
                                    cover_position: position,
                                  },
                                }
                              : item,
                          ),
                        );
                        showToast("Cover position saved");
                      }}
                    />
                  ))}
                </div>
              </section>
            ),
        )
      )}

      {profiles.length > 0 && visibleProfiles.length === 0 && (
        <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900 p-10 text-center">
          <p className="text-sm font-semibold text-zinc-200">
            No profiles match the current view
          </p>
          <p className="mt-2 text-xs text-zinc-500">
            {searchQuery.trim()
              ? "Try a different search term or switch filters."
              : "Try switching back to all profiles or another group."}
          </p>
          <button
            onClick={() => {
              setSearchQuery("");
              setListFilter("all");
            }}
            className="mt-2 min-h-11 text-sm font-semibold text-accent hover:underline"
          >
            Clear filters
          </button>
        </div>
      )}

      <ProfileFormModal
        open={showProfileForm}
        onClose={() => setShowProfileForm(false)}
        editingProfile={editingProfile}
        formData={formData}
        setFormData={setFormData}
        allergyInput={allergyInput}
        setAllergyInput={setAllergyInput}
        saving={saving}
        onSave={saveProfile}
        onProfilePicUpload={handleProfilePicUpload}
      />

      {/* Confirm Delete */}
      <ConfirmDialog
        isOpen={confirmDelete.open}
        title="Delete Profile"
        description={`Are you sure you want to delete "${confirmDelete.name}"?`}
        onConfirm={() => {
          deleteProfile(confirmDelete.id);
          setConfirmDelete({ open: false, id: "", name: "" });
        }}
        onClose={() => setConfirmDelete({ open: false, id: "", name: "" })}
      />
      <Toast
        message={toast.message}
        type={toast.type}
        isVisible={toast.visible}
        onClose={() => setToast((t) => ({ ...t, visible: false }))}
      />

      {cropUrl && (
        <ImageCropper
          imageSrc={cropUrl}
          onClose={closeCropper}
          onCropComplete={handleCropComplete}
        />
      )}

      {previewDoc && (
        <DocPreview
          src={`data:${previewDoc.contentType};base64,${previewDoc.src}`}
          contentType={previewDoc.contentType}
          filename={previewDoc.filename}
          size={previewDoc.size}
          onClose={() => setPreviewDoc(null)}
        />
      )}
    </div>
  );
}
