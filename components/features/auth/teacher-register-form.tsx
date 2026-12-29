"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { Button, PasswordField, TextField } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";

interface RegisterErrors {
  fullName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function mapRegisterError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("already registered") || lower.includes("already exists")) {
    return "An account with this email already exists. Try signing in instead.";
  }
  if (lower.includes("password should be")) {
    return "Please choose a stronger password (at least 8 characters).";
  }
  if (lower.includes("rate limit")) {
    return "Too many attempts right now. Please wait a minute and try again.";
  }
  return message || "Unable to create your account right now. Please try again.";
}

export function TeacherRegisterForm() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [institution, setInstitution] = useState("");
  const [department, setDepartment] = useState("Computer Engineering");
  const [subjectTaught, setSubjectTaught] = useState("");
  const [designation, setDesignation] = useState("");
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const nameRef = useRef<HTMLDivElement>(null);
  const emailRef = useRef<HTMLDivElement>(null);
  const passwordRef = useRef<HTMLDivElement>(null);
  const confirmRef = useRef<HTMLDivElement>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const nextErrors: RegisterErrors = {};
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) {
      nextErrors.fullName = "Please enter your full name.";
    }
    if (!trimmedEmail) {
      nextErrors.email = "Please enter your faculty email address.";
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      nextErrors.email = "Please enter a valid email address.";
    }
    if (password.length < 8) {
      nextErrors.password = "Password must be at least 8 characters.";
    }
    if (!confirmPassword) {
      nextErrors.confirmPassword = "Please re-enter your password.";
    } else if (confirmPassword !== password) {
      nextErrors.confirmPassword = "Passwords do not match.";
    }

    setErrors(nextErrors);

    if (nextErrors.fullName) {
      nameRef.current?.querySelector("input")?.focus();
      return;
    }
    if (nextErrors.email) {
      emailRef.current?.querySelector("input")?.focus();
      return;
    }
    if (nextErrors.password) {
      passwordRef.current?.querySelector("input")?.focus();
      return;
    }
    if (nextErrors.confirmPassword) {
      confirmRef.current?.querySelector("input")?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      // NEVER send teacher_approved from the browser; DB defaults it to false.
      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          data: {
            full_name: trimmedName,
            role: "teacher",
            institution: institution.trim(),
            department: department.trim(),
            subject_taught: subjectTaught.trim(),
            designation: designation.trim(),
          },
        },
      });

      if (error) {
        setFormError(mapRegisterError(error.message));
        setSubmitting(false);
        return;
      }

      if (!data.session) {
        setConfirmationEmail(trimmedEmail);
        setSubmitting(false);
        return;
      }

      router.push("/teacher/insights");
      router.refresh();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? mapRegisterError(err.message)
          : "Unable to create your account right now. Please try again."
      );
      setSubmitting(false);
    }
  };

  if (confirmationEmail) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-control border border-border-subtle bg-surface p-6 text-center">
        <CheckCircle2 className="h-8 w-8 text-success" aria-hidden="true" />
        <h2 className="font-heading text-lg font-semibold text-ink">
          Check your email — waiting for approval
        </h2>
        <p className="max-w-md text-sm text-ink-muted">
          We sent a verification link to{" "}
          <strong className="font-semibold text-ink">{confirmationEmail}</strong>.
          Once verified, your teacher account will remain{" "}
          <strong>waiting for approval</strong> until an administrator enables
          insights access.
        </p>
        <Link
          href="/login/teacher"
          className="mt-2 inline-flex h-10 items-center rounded-control bg-sidebar px-4 text-sm font-medium text-on-sidebar hover:bg-navy-surface"
        >
          Go to Teacher Login
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      {formError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-control border border-error/25 bg-error-bg px-3.5 py-2.5 text-xs font-medium text-error"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div ref={nameRef}>
          <TextField
            name="fullName"
            label="Full name"
            required
            placeholder="Prof. Anjali Deshmukh"
            value={fullName}
            error={errors.fullName}
            onChange={(event) => {
              setFullName(event.target.value);
              if (errors.fullName) {
                setErrors((prev) => ({ ...prev, fullName: undefined }));
              }
            }}
          />
        </div>

        <div ref={emailRef}>
          <TextField
            name="email"
            label="Faculty email address"
            type="email"
            required
            autoComplete="email"
            placeholder="faculty@college.edu"
            value={email}
            error={errors.email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (errors.email) {
                setErrors((prev) => ({ ...prev, email: undefined }));
              }
            }}
          />
        </div>

        <div ref={passwordRef}>
          <PasswordField
            name="password"
            label="Password"
            required
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            error={errors.password}
            onChange={(event) => {
              setPassword(event.target.value);
              if (errors.password) {
                setErrors((prev) => ({ ...prev, password: undefined }));
              }
            }}
          />
        </div>

        <div ref={confirmRef}>
          <PasswordField
            name="confirmPassword"
            label="Confirm password"
            required
            autoComplete="new-password"
            placeholder="Re-enter your password"
            value={confirmPassword}
            error={errors.confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              if (errors.confirmPassword) {
                setErrors((prev) => ({ ...prev, confirmPassword: undefined }));
              }
            }}
          />
        </div>

        <TextField
          name="institution"
          label="Institution / College"
          placeholder="e.g. Pune Institute of Technology"
          value={institution}
          onChange={(event) => setInstitution(event.target.value)}
        />

        <TextField
          name="department"
          label="Department"
          placeholder="Computer Engineering"
          value={department}
          onChange={(event) => setDepartment(event.target.value)}
        />

        <TextField
          name="subjectTaught"
          label="Subject taught"
          placeholder="e.g. Computer Organization & Architecture"
          value={subjectTaught}
          onChange={(event) => setSubjectTaught(event.target.value)}
        />

        <TextField
          name="designation"
          label="Designation"
          placeholder="e.g. Assistant Professor"
          value={designation}
          onChange={(event) => setDesignation(event.target.value)}
        />
      </div>

      <p className="rounded-control border border-border-subtle bg-surface px-3.5 py-2.5 text-xs text-ink-muted">
        New faculty accounts start as{" "}
        <strong className="font-medium text-ink">waiting for approval</strong>.
        An administrator must approve your account before anonymized doubt
        insights become visible.
      </p>

      <Button
        type="submit"
        variant="navy"
        loading={submitting}
        className="mt-1 w-full"
      >
        Create teacher account
      </Button>
    </form>
  );
}
