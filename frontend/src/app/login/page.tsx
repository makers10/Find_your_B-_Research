"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { rpc, setAuthSession } from "@/lib/rpc";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res =
        mode === "register"
          ? await rpc.register({ email, name, password })
          : await rpc.login({ email, password });
      setAuthSession(res.token, res.user);
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-md items-center justify-center">
      <Card className="w-full">
        <CardHeader className="space-y-3 text-center">
          <div className="mx-auto rounded-xl bg-white p-2.5 shadow-sm ring-1 ring-border">
            <img src="/logo.png" alt="Find your Billion$ Research" className="h-14 w-auto object-contain" />
          </div>
          <CardTitle className="text-lg">
            {mode === "login" ? "Sign in to Workspace" : "Create Research Account"}
          </CardTitle>
          <CardDescription className="text-xs">
            {mode === "register"
              ? "The first registered user becomes workspace Admin; additional users join as Members."
              : "Access your team's research, pain points, and scored opportunities."}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <Tabs value={mode} onValueChange={(v) => setMode(v as "login" | "register")}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="login">Sign In</TabsTrigger>
              <TabsTrigger value="register">Create Account</TabsTrigger>
            </TabsList>
          </Tabs>

          {error && (
            <Alert>
              <AlertDescription className="text-xs text-destructive">{error}</AlertDescription>
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === "register" && (
              <div className="space-y-1">
                <label className="text-xs font-medium" htmlFor="name">
                  Full Name
                </label>
                <Input
                  id="name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Morgan"
                />
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-medium" htmlFor="email">
                Email
              </label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium" htmlFor="password">
                Password {mode === "register" && "(min 8 characters)"}
              </label>
              <Input
                id="password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Please wait..." : mode === "login" ? "Sign In" : "Create Account"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
