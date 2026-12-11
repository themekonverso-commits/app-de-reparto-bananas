import { SignUp } from "@clerk/nextjs";
import { Suspense } from "react";
import AuthScreen from "@/components/AuthScreen";

export default function SignUpPage() {
  return (
    <AuthScreen>
      <Suspense>
        <SignUp />
      </Suspense>
    </AuthScreen>
  );
}
