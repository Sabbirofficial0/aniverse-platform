package com.aniverse.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

val Ink = Color(0xFF0F1117)
val InkElevated = Color(0xFF181B24)
val InkSoft = Color(0xFF232735)
val Violet = Color(0xFF8B5CF6)
val Cyan = Color(0xFF06B6D4)
val Rose = Color(0xFFF472B6)
val TextPrimary = Color(0xFFE8EAF0)
val TextSecondary = Color(0xFF9AA3B2)

private val Scheme = darkColorScheme(
    primary = Violet,
    onPrimary = Color.White,
    primaryContainer = Color(0xFF2B2350),
    onPrimaryContainer = Color(0xFFE9E1FF),
    secondary = Cyan,
    onSecondary = Color(0xFF04222B),
    background = Ink,
    onBackground = TextPrimary,
    surface = InkElevated,
    onSurface = TextPrimary,
    surfaceVariant = InkSoft,
    onSurfaceVariant = TextSecondary,
    outline = Color(0xFF3A4152),
    error = Color(0xFFFF6B6B),
    onError = Color(0xFF2A0A0A)
)

private val AniVerseTypography = Typography(
    headlineMedium = TextStyle(fontSize = 26.sp, fontWeight = FontWeight.Bold, letterSpacing = (-0.4).sp),
    titleLarge = TextStyle(fontSize = 20.sp, fontWeight = FontWeight.SemiBold),
    titleMedium = TextStyle(fontSize = 16.sp, fontWeight = FontWeight.SemiBold),
    bodyMedium = TextStyle(fontSize = 14.sp, lineHeight = 21.sp),
    bodySmall = TextStyle(fontSize = 12.sp, lineHeight = 17.sp),
    labelMedium = TextStyle(fontSize = 12.sp, fontWeight = FontWeight.Medium)
)

@Composable
fun AniVerseTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = Scheme,
        typography = AniVerseTypography,
        content = content
    )
}
