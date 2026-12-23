import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { GoogleButton } from '@/components/GoogleButton';
import { Logo } from '@/components/Logo';
import { Banner, Button, Field, Screen, T } from '@/components/ui';
import { authErrorMessage } from '@/features/auth/AuthProvider';
import { loginSchema, type LoginValues } from '@/features/auth/schemas';
import { supabase } from '@/lib/supabase/client';
import { fontSize, spacing, useTheme } from '@/theme';

export default function LoginScreen() {
  const { colors } = useTheme();
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    const { error: e } = await supabase.auth.signInWithPassword({
      email: values.email,
      password: values.password,
    });
    if (e) setError(authErrorMessage(e.message));
  });

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen contentStyle={{ justifyContent: 'center', flexGrow: 1 }}>
        <View style={{ alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xl }}>
          <Logo size={112} />
          <T variant="title" style={{ fontSize: fontSize.xxl, fontWeight: '800' }}>
            STABL
          </T>
          <T color={colors.textMuted}>Tranquilidad financiera</T>
        </View>
        {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
        <Controller
          control={control}
          name="email"
          render={({ field, fieldState }) => (
            <Field
              label="Correo"
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="password"
          render={({ field, fieldState }) => (
            <Field
              label="Contraseña"
              secureTextEntry
              autoComplete="password"
              textContentType="password"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              onSubmitEditing={() => onSubmit()}
              error={fieldState.error?.message}
            />
          )}
        />
        <Button title="Entrar" onPress={onSubmit} loading={formState.isSubmitting} />
        <GoogleButton />
        <View style={{ alignItems: 'center' }}>
          <Link style={{ padding: spacing.md }} href="/registro">
            <T color={colors.link} style={{ fontWeight: '700' }}>
              ¿No tienes cuenta? Crea una
            </T>
          </Link>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
