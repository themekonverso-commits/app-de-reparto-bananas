import { Suspense } from "react";
import AuthScreen from "@/components/AuthScreen";
import FormularioAcceso from "@/components/FormularioAcceso";

export default function SignInPage() {
  return (
    <AuthScreen>
      <Suspense>
        <FormularioAcceso tipo="entrar" />
      </Suspense>
    </AuthScreen>
  );
}
