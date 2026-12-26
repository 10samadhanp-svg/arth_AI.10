"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { Button, PasswordField, Select, TextField } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";

interface RegisterErrors {
  fullName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  terms?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const branchOptions = [
  { value: "Computer Engineering", label: "Computer Engineering" },
  { value: "Information Technology", label: "Information Technology" },
  {
    value: "Electronics & Telecommunication (ECE)",
    label: "Electronics & Telecommunication (ECE)",
  },
  { value: "Electrical Engineering", label: "Electrical Engineering" },
  { value: "Mechanical Engineering", label: "Mechanical Engineering" },
  { value: "Civil Engineering", label: "Civil Engineering" },
  { value: "Other", label: "Other" },
];

const semesterOptions = [
  { value: "Semester 1", label: "Undergraduate · Semester 1" },
  { value: "Semester 2", label: "Undergraduate · Semester 2" },
  { value: "Semester 3", label: "Undergraduate · Semester 3" },
  { value: "Semester 4", label: "Undergraduate · Semester 4" },
  { value: "Semester 5", label: "Undergraduate · Semester 5" },
  { value: "Semester 6", label: "Undergraduate · Semester 6" },
  { value: "Semester 7", label: "Undergraduate · Semester 7" },
  { value: "Semester 8", label: "Undergraduate · Semester 8" },
  { value: "Diploma / Other", label: "Diploma / Other" },
];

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
  if (lower.includes("not configured")) {
    return message;
  }
  return message || "Unable to create your account right now. Please try again.";
}

export function StudentRegisterForm() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [institution, setInstitution] = useState("");
  const [branch, setBranch] = useState("Computer Engineering");
  const [semester, setSemester] = useState("Semester 4");
  const [language, setLanguage] = useState<"en" | "mr">("en");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const nameRef = useRef<HTMLDivElement>(null);
  const emailRef = useRef<HTMLDivElement>(null);
  const passwordRef = useRef<HTMLDivElement>(null);
  const confirmRef = useRef<HTMLDivElement>(null);
  const termsRef = useRef<HTMLInputElement>(null);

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
      nextErrors.email = "Please enter your email address.";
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

    if (!acceptedTerms) {
      nextErrors.terms = "Please agree to the terms to continue.";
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
    if (nextErrors.terms) {
      termsRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          data: {
            full_name: trimmedName,
            role: "student",
            institution: institution.trim() || null,
            branch,
            semester,
            preferred_language: language,
          },
        },
      });

      if (error) {
        setFormError(mapRegisterError(error.message));
        setSubmitting(false);
        return;
      }

      if (data.session) {
        router.push("/dashboard");
        router.refresh();
        return;
      }

      setConfirmationEmail(trimmedEmail);
      setSubmitting(false);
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
      <div
        role="status"
        className="flex flex-col gap-4 rounded-control border border-success/25 bg-success-bg p-5 text-sm text-success"
      >
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <p className="font-heading font-semibold">Check your email</p>
            <p className="text-xs leading-relaxed">
              We sent a confirmation link to{" "}
              <span className="font-mono font-semibold">{confirmationEmail}</span>
              . Open it to activate your account, then sign in.
            </p>
          </div>
        </div>
        <Link
          href="/login/student"
          className="inline-flex h-10 w-fit items-center justify-center rounded-control bg-primary px-4 text-xs font-medium text-white transition-colors duration-150 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Go to Student Login
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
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
            autoComplete="name"
            placeholder="e.g. Aarav Kulkarni"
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
            label="Email address"
            type="email"
            required
            autoComplete="email"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="aarav@university.edu"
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
            placeholder="Minimum 8 characters"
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
            placeholder="Re-enter password"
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
          label="Institution / College (optional)"
          autoComplete="organization"
          placeholder="e.g. COEP Technological University"
          value={institution}
          onChange={(event) => setInstitution(event.target.value)}
        />

        <Select
          name="branch"
          label="Course / Branch"
          required
          options={branchOptions}
          value={branch}
          onChange={(event) => setBranch(event.target.value)}
        />

        <Select
          name="semester"
          label="Current semester or learning level"
          required
          options={semesterOptions}
          value={semester}
          onChange={(event) => setSemester(event.target.value)}
        />

        <fieldset className="flex flex-col gap-1.5">
          <legend className="text-sm font-medium text-ink">
            Preferred language
            <span className="ml-0.5 text-error" aria-hidden="true">
              *
            </span>
          </legend>
          <div className="grid grid-cols-2 gap-2.5">
            <label
              className={`flex h-11 items-center gap-2 rounded-control border px-3 text-sm font-medium transition-colors duration-150 cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-0 has-[:focus-visible]:outline-primary ${
                language === "en"
                  ? "border-primary bg-highlight text-on-highlight"
                  : "border-border-subtle bg-surface-muted text-ink hover:border-border-strong"
              }`}
            >
              <input
                type="radio"
                name="language"
                value="en"
                checked={language === "en"}
                onChange={() => setLanguage("en")}
                className="h-4 w-4 accent-primary"
              />
              <span>English</span>
            </label>

            <label
              className={`flex h-11 items-center gap-2 rounded-control border px-3 text-sm font-medium transition-colors duration-150 cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-0 has-[:focus-visible]:outline-primary ${
                language === "mr"
                  ? "border-primary bg-highlight text-on-highlight"
                  : "border-border-subtle bg-surface-muted text-ink hover:border-border-strong"
              }`}
            >
              <input
                type="radio"
                name="language"
                value="mr"
                checked={language === "mr"}
                onChange={() => setLanguage("mr")}
                className="h-4 w-4 accent-primary"
              />
              <span className="truncate">मराठी (Marathi)</span>
            </label>
          </div>
        </fieldset>
      </div>

      <div className="flex flex-col gap-1">
        <label className="flex items-start gap-2.5 text-xs text-ink-muted cursor-pointer">
          <input
            ref={termsRef}
            type="checkbox"
            name="terms"
            required
            checked={acceptedTerms}
            aria-invalid={errors.terms ? true : undefined}
            aria-describedby={errors.terms ? "terms-error" : undefined}
            onChange={(event) => {
              setAcceptedTerms(event.target.checked);
              if (errors.terms) {
                setErrors((prev) => ({ ...prev, terms: undefined }));
              }
            }}
            className="mt-0.5 h-4 w-4 shrink-0 rounded accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          />
          <span>
            I agree to the ArthAI Terms of Service and Academic Privacy Policy.
            <span className="ml-0.5 text-error" aria-hidden="true">
              *
            </span>
          </span>
        </label>
        {errors.terms && (
          <p id="terms-error" role="alert" className="text-xs text-error">
            {errors.terms}
          </p>
        )}
      </div>

      <Button
        type="submit"
        variant="primary"
        loading={submitting}
        className="w-full"
      >
        Create Account
      </Button>
    </form>
  );
}
