import { SignIn } from "@clerk/nextjs";
import { Suspense } from "react";
import AuthScreen from "@/components/AuthScreen";

export default function SignInPage() {
  return (
    <AuthScreen>
      <Suspense>
        <SignIn />
      </Suspense>
    </AuthScreen>
  );
}
