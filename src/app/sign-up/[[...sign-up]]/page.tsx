import { Suspense } from "react";
import AuthScreen from "@/components/AuthScreen";
import FormularioAcceso from "@/components/FormularioAcceso";

export default function SignUpPage() {
  return (
    <AuthScreen>
      <Suspense>
        <FormularioAcceso tipo="registro" />
      </Suspense>
    </AuthScreen>
  );
}
