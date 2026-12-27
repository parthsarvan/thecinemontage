package com.thecinemontage.android.ui.components

import android.content.Context
import android.content.Intent
import android.graphics.*
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import coil3.compose.AsyncImage
import com.thecinemontage.android.data.ApiClient
import com.thecinemontage.android.models.*
import com.thecinemontage.android.ui.theme.CinemaTheme
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.Request
import java.io.File
import java.io.FileOutputStream

data class VerdictCardPayload(
    val title: String,
    val slug: String,
    val releaseYear: Int,
    val mediaType: MediaType,
    val language: String,
    val posterUrl: String,
    val score: Double,
    val verdict: VerdictInfo,
    val sourceLabel: String,
    val reviewerName: String,
    val quote: String? = null,
    val criticScore: Double? = null,
    val criticCount: Int = 0,
    val roomScore: Double? = null,
    val roomCount: Int = 0,
    val isCriticCard: Boolean = false,
)

data class ShareCardSheetState(
    val primary: VerdictCardPayload,
    val alternate: VerdictCardPayload? = null,
)

private enum class CardFormat(val label: String, val width: Int, val height: Int, val ratio: Float) {
    STORY("Story / Status (9:16)", 1080, 1920, 9f / 16f),
    SQUARE("Square / X (1:1)", 1080, 1080, 1f),
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ShareVerdictCardSheet(
    state: ShareCardSheetState,
    onDismiss: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var format by remember { mutableStateOf(CardFormat.STORY) }
    var useAlternate by remember { mutableStateOf(false) }
    var isSharing by remember { mutableStateOf(false) }

    val activePayload = if (useAlternate && state.alternate != null) state.alternate else state.primary
    val accentHex = if (activePayload.isCriticCard) CinemaTheme.HeroPurple else CinemaTheme.HeroGold

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = CinemaTheme.Background,
        contentColor = CinemaTheme.TextPrimary,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp)
                .navigationBarsPadding(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(7.dp)
                ) {
                    Icon(Icons.Filled.AutoAwesome, contentDescription = null, tint = CinemaTheme.GoldText, modifier = Modifier.size(18.dp))
                    Text(
                        text = "Share Verdict Card",
                        color = CinemaTheme.TextPrimary,
                        fontSize = 19.sp,
                        fontWeight = FontWeight.Black
                    )
                }
                IconButton(onClick = onDismiss) {
                    Icon(Icons.Filled.Close, contentDescription = "Close", tint = CinemaTheme.TextSecondary)
                }
            }

            if (state.alternate != null) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(CircleShape)
                        .background(CinemaTheme.Surface)
                        .border(1.dp, CinemaTheme.SubtleBorder, CircleShape)
                        .padding(4.dp)
                ) {
                    listOf(false to "The Founder's Cut", true to "My Verdict").forEach { (alt, label) ->
                        val selected = useAlternate == alt
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(CircleShape)
                                .background(if (selected) CinemaTheme.Gold else Color.Transparent)
                                .clickable { useAlternate = alt }
                                .padding(vertical = 8.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = label,
                                color = if (selected) Color.Black else CinemaTheme.TextSecondary,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                }
            }

            // Format Switcher (9:16 vs 1:1)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                CardFormat.entries.forEach { f ->
                    val active = format == f
                    Text(
                        text = f.label,
                        color = if (active) Color.Black else CinemaTheme.TextPrimary,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier
                            .clip(CircleShape)
                            .background(if (active) CinemaTheme.Gold else CinemaTheme.Surface)
                            .border(0.9.dp, if (active) CinemaTheme.Gold else CinemaTheme.SubtleBorder, CircleShape)
                            .clickable { format = f }
                            .padding(horizontal = 14.dp, vertical = 8.dp)
                    )
                }
            }

            // Live Dark-Cinema Preview Card (explicit dp dimensions + tight lineHeights so 1:1 is a true crisp square!)
            val isStory = format == CardFormat.STORY
            Box(
                modifier = Modifier
                    .size(
                        width = if (isStory) 248.dp else 320.dp,
                        height = if (isStory) 440.dp else 320.dp
                    )
                    .clip(RoundedCornerShape(22.dp))
                    .background(
                        Brush.verticalGradient(
                            if (activePayload.isCriticCard) listOf(Color(0xFF1A1026), Color(0xFF0A0B12))
                            else listOf(Color(0xFF181410), Color(0xFF0A0B12))
                        )
                    )
                    .border(1.dp, accentHex.copy(alpha = 0.45f), RoundedCornerShape(22.dp))
                    .padding(16.dp)
            ) {
                Column(
                    modifier = Modifier.fillMaxSize(),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.SpaceBetween
                ) {
                    // Brand Top
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                text = "theCineMontage",
                                color = Color.White,
                                fontSize = 12.sp,
                                lineHeight = 14.sp,
                                fontWeight = FontWeight.Black
                            )
                            Text(
                                text = "AD-FREE CINEMA VERDICTS",
                                color = accentHex,
                                fontSize = 7.5.sp,
                                lineHeight = 10.sp,
                                fontWeight = FontWeight.ExtraBold
                            )
                        }
                        if (activePayload.isCriticCard) {
                            Text(
                                text = "★ CRITIC",
                                color = CinemaTheme.HeroPurple,
                                fontSize = 8.sp,
                                lineHeight = 10.sp,
                                fontWeight = FontWeight.Black,
                                modifier = Modifier
                                    .clip(CircleShape)
                                    .background(CinemaTheme.HeroPurple.copy(alpha = 0.2f))
                                    .padding(horizontal = 7.dp, vertical = 3.dp)
                            )
                        }
                    }

                    if (isStory) {
                        // Story 9:16: Centered Poster + Title/Meta stacked
                        AsyncImage(
                            model = activePayload.posterUrl,
                            contentDescription = activePayload.title,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .width(114.dp)
                                .aspectRatio(2f / 3f)
                                .clip(RoundedCornerShape(12.dp))
                                .border(1.dp, Color.White.copy(alpha = 0.2f), RoundedCornerShape(12.dp))
                        )

                        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            Text(
                                text = activePayload.title,
                                color = Color.White,
                                fontSize = 14.sp,
                                lineHeight = 18.sp,
                                fontWeight = FontWeight.Black,
                                textAlign = TextAlign.Center,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = "${activePayload.mediaType.displayName.uppercase()} • ${activePayload.releaseYear} • ${activePayload.language.uppercase()}",
                                color = Color.White.copy(alpha = 0.65f),
                                fontSize = 8.sp,
                                lineHeight = 11.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    } else {
                        // Square 1:1: Side-by-side Poster + Title/Meta (true 1:1 editorial card)
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            AsyncImage(
                                model = activePayload.posterUrl,
                                contentDescription = activePayload.title,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .width(74.dp)
                                    .height(111.dp)
                                    .clip(RoundedCornerShape(10.dp))
                                    .border(1.dp, Color.White.copy(alpha = 0.22f), RoundedCornerShape(10.dp))
                            )
                            Column(
                                modifier = Modifier.weight(1f),
                                verticalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Text(
                                    text = activePayload.title,
                                    color = Color.White,
                                    fontSize = 16.sp,
                                    lineHeight = 20.sp,
                                    fontWeight = FontWeight.Black,
                                    maxLines = 3,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = "${activePayload.mediaType.displayName.uppercase()} • ${activePayload.releaseYear} • ${activePayload.language.uppercase()}",
                                    color = Color.White.copy(alpha = 0.65f),
                                    fontSize = 9.sp,
                                    lineHeight = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    maxLines = 2
                                )
                            }
                        }
                    }

                    // Verdict Box
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(Color.White.copy(alpha = 0.06f))
                            .border(0.8.dp, accentHex.copy(alpha = 0.38f), RoundedCornerShape(12.dp))
                            .padding(10.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text(
                            text = activePayload.sourceLabel.uppercase(),
                            color = accentHex,
                            fontSize = 8.sp,
                            lineHeight = 10.sp,
                            fontWeight = FontWeight.ExtraBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(9.dp)
                        ) {
                            Column(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(activePayload.verdict.tier.scoreBadgeFill)
                                    .padding(horizontal = 9.dp, vertical = 6.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(1.dp)
                            ) {
                                Text(
                                    text = CineScoring.format(activePayload.score),
                                    color = activePayload.verdict.tier.scoreBadgeText,
                                    fontSize = 15.sp,
                                    lineHeight = 17.sp,
                                    fontWeight = FontWeight.Black
                                )
                                Text(
                                    text = "OUT OF 5",
                                    color = activePayload.verdict.tier.scoreBadgeText.copy(alpha = 0.85f),
                                    fontSize = 6.5.sp,
                                    lineHeight = 8.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                            Text(
                                text = activePayload.verdict.message,
                                color = Color.White,
                                fontSize = 10.5.sp,
                                lineHeight = 14.sp,
                                fontWeight = FontWeight.Bold,
                                maxLines = 3,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f)
                            )
                        }

                        // Option 1 Smart Critics / Room Mini-Pill Strip (only when rated!)
                        if (!activePayload.isCriticCard && (activePayload.criticScore != null || activePayload.roomScore != null)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                activePayload.criticScore?.let { cs ->
                                    Text(
                                        text = "★ Critics ${CineScoring.format(cs)}/5",
                                        color = CinemaTheme.HeroPurple,
                                        fontSize = 8.sp,
                                        lineHeight = 10.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        modifier = Modifier
                                            .clip(CircleShape)
                                            .background(CinemaTheme.HeroPurple.copy(alpha = 0.18f))
                                            .padding(horizontal = 7.dp, vertical = 3.dp)
                                    )
                                }
                                activePayload.roomScore?.let { rs ->
                                    Text(
                                        text = "The Room ${CineScoring.format(rs)}/5",
                                        color = CinemaTheme.HeroIndigo,
                                        fontSize = 8.sp,
                                        lineHeight = 10.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        modifier = Modifier
                                            .clip(CircleShape)
                                            .background(CinemaTheme.HeroIndigo.copy(alpha = 0.18f))
                                            .padding(horizontal = 7.dp, vertical = 3.dp)
                                    )
                                }
                            }
                        }
                    }

                    Text(
                        text = "thecinemontage.com",
                        color = accentHex,
                        fontSize = 9.5.sp,
                        lineHeight = 12.sp,
                        fontWeight = FontWeight.ExtraBold
                    )
                }
            }

            Button(
                onClick = {
                    scope.launch {
                        isSharing = true
                        runCatching {
                            val pngFile = renderAndSaveVerdictCardPng(context, activePayload, format)
                            val uri = FileProvider.getUriForFile(
                                context,
                                "${context.packageName}.fileprovider",
                                pngFile
                            )
                            val shareIntent = Intent(Intent.ACTION_SEND).apply {
                                type = "image/png"
                                putExtra(Intent.EXTRA_STREAM, uri)
                                putExtra(
                                    Intent.EXTRA_TEXT,
                                    "\"${activePayload.title}\" — ${CineScoring.format(activePayload.score)}/5 on theCineMontage: https://thecinemontage.com/title/${activePayload.slug}"
                                )
                                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                            }
                            context.startActivity(Intent.createChooser(shareIntent, "Share HD Verdict Card"))
                        }
                        isSharing = false
                    }
                },
                enabled = !isSharing,
                colors = ButtonDefaults.buttonColors(
                    containerColor = CinemaTheme.Gold,
                    contentColor = Color.Black
                ),
                shape = CircleShape,
                modifier = Modifier.fillMaxWidth().height(50.dp)
            ) {
                if (isSharing) {
                    CircularProgressIndicator(color = Color.Black, strokeWidth = 2.dp, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                } else {
                    Icon(Icons.Filled.Share, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                }
                Text("Share HD PNG to Stories / Apps", fontSize = 14.5.sp, fontWeight = FontWeight.Black)
            }
        }
    }
}

private suspend fun renderAndSaveVerdictCardPng(
    context: Context,
    payload: VerdictCardPayload,
    format: CardFormat,
): File = withContext(Dispatchers.IO) {
    val w = format.width
    val h = format.height
    val isStory = format == CardFormat.STORY

    val posterBmp: Bitmap? = runCatching {
        val req = Request.Builder().url(payload.posterUrl).build()
        ApiClient.okHttp.newCall(req).execute().use { res ->
            if (!res.isSuccessful) null else res.body?.bytes()?.let { BitmapFactory.decodeByteArray(it, 0, it.size) }
        }
    }.getOrNull()

    val bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)

    // Background Gradient
    val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        shader = LinearGradient(
            0f, 0f, 0f, h.toFloat(),
            intArrayOf(
                if (payload.isCriticCard) 0xFF1C102B.toInt() else 0xFF1A1510.toInt(),
                0xFF0A0C14.toInt(),
                0xFF06070B.toInt()
            ),
            floatArrayOf(0f, 0.55f, 1f),
            Shader.TileMode.CLAMP
        )
    }
    canvas.drawRect(0f, 0f, w.toFloat(), h.toFloat(), bgPaint)

    val accentInt = if (payload.isCriticCard) 0xFFC084FC.toInt() else 0xFFF5C518.toInt()

    // Header brand text
    val brandPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = android.graphics.Color.WHITE
        textSize = 44f
        typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
    }
    val subPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = accentInt
        textSize = 24f
        typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
    }
    canvas.drawText("theCineMontage", 80f, if (isStory) 130f else 90f, brandPaint)
    canvas.drawText("AD-FREE CINEMA VERDICTS", 80f, if (isStory) 166f else 124f, subPaint)

    // Poster + Title/Meta (Centered vertical on 9:16 Story, Side-by-side on 1:1 Square so Verdict Box never clips!)
    val boxTop: Float
    if (isStory) {
        val posterW = 500f
        val posterH = posterW * 1.5f
        val posterLeft = (w - posterW) / 2f
        val posterTop = 240f
        val posterRect = RectF(posterLeft, posterTop, posterLeft + posterW, posterTop + posterH)
        val posterPath = Path().apply { addRoundRect(posterRect, 36f, 36f, Path.Direction.CW) }

        if (posterBmp != null) {
            canvas.save()
            canvas.clipPath(posterPath)
            canvas.drawBitmap(posterBmp, null, posterRect, Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG))
            canvas.restore()
        } else {
            canvas.drawRoundRect(posterRect, 36f, 36f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF191D2B.toInt() })
        }
        canvas.drawRoundRect(
            posterRect,
            36f,
            36f,
            Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = 3f
                color = 0x44FFFFFF
            }
        )

        val titlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = android.graphics.Color.WHITE
            textSize = 56f
            textAlign = Paint.Align.CENTER
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        val titleY = posterTop + posterH + 95f
        val displayTitle = if (payload.title.length > 34) payload.title.take(33) + "…" else payload.title
        canvas.drawText(displayTitle, w / 2f, titleY, titlePaint)

        val metaPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = 0xAAFFFFFF.toInt()
            textSize = 26f
            textAlign = Paint.Align.CENTER
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        canvas.drawText(
            "${payload.mediaType.displayName.uppercase()} • ${payload.releaseYear} • ${payload.language.uppercase()}",
            w / 2f,
            titleY + 46f,
            metaPaint
        )
        boxTop = titleY + 100f
    } else {
        val posterW = 260f
        val posterH = 390f
        val posterLeft = 80f
        val posterTop = 165f
        val posterRect = RectF(posterLeft, posterTop, posterLeft + posterW, posterTop + posterH)
        val posterPath = Path().apply { addRoundRect(posterRect, 28f, 28f, Path.Direction.CW) }

        if (posterBmp != null) {
            canvas.save()
            canvas.clipPath(posterPath)
            canvas.drawBitmap(posterBmp, null, posterRect, Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG))
            canvas.restore()
        } else {
            canvas.drawRoundRect(posterRect, 28f, 28f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF191D2B.toInt() })
        }
        canvas.drawRoundRect(
            posterRect,
            28f,
            28f,
            Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = 3f
                color = 0x44FFFFFF
            }
        )

        val textX = posterLeft + posterW + 42f
        val titlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = android.graphics.Color.WHITE
            textSize = 48f
            textAlign = Paint.Align.LEFT
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        val tWords = payload.title.split(" ")
        val tLine1 = StringBuilder()
        val tLine2 = StringBuilder()
        for (word in tWords) {
            if (tLine1.length + word.length <= 20) {
                if (tLine1.isNotEmpty()) tLine1.append(" ")
                tLine1.append(word)
            } else if (tLine2.length + word.length <= 22) {
                if (tLine2.isNotEmpty()) tLine2.append(" ")
                tLine2.append(word)
            }
        }
        val baseY = posterTop + 150f
        canvas.drawText(tLine1.toString(), textX, baseY, titlePaint)
        val metaY = if (tLine2.isNotEmpty()) {
            canvas.drawText(tLine2.toString(), textX, baseY + 58f, titlePaint)
            baseY + 114f
        } else {
            baseY + 56f
        }

        val metaPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = 0xAAFFFFFF.toInt()
            textSize = 26f
            textAlign = Paint.Align.LEFT
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        canvas.drawText(
            "${payload.mediaType.displayName.uppercase()} • ${payload.releaseYear} • ${payload.language.uppercase()}",
            textX,
            metaY,
            metaPaint
        )
        boxTop = 605f
    }

    // Verdict Box
    val hasSecondaryStrip = !payload.isCriticCard && (payload.criticScore != null || payload.roomScore != null)
    val boxH = if (hasSecondaryStrip) 320f else 255f
    val boxRect = RectF(80f, boxTop, w - 80f, boxTop + boxH)
    canvas.drawRoundRect(boxRect, 32f, 32f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF131623.toInt() })
    canvas.drawRoundRect(
        boxRect,
        32f,
        32f,
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 2.5f
            color = (accentInt and 0x00FFFFFF) or 0x66000000
        }
    )

    val labelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = accentInt
        textSize = 26f
        typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
    }
    canvas.drawText(payload.sourceLabel.uppercase().take(42), 120f, boxTop + 56f, labelPaint)

    // Score Square
    val scoreRect = RectF(120f, boxTop + 82f, 290f, boxTop + 215f)
    canvas.drawRoundRect(
        scoreRect,
        24f,
        24f,
        Paint(Paint.ANTI_ALIAS_FLAG).apply { color = payload.verdict.tier.scoreBadgeFill.toArgb() }
    )
    val scoreNumPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = payload.verdict.tier.scoreBadgeText.toArgb()
        textSize = 62f
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
    }
    val scoreSubPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = payload.verdict.tier.scoreBadgeText.toArgb()
        textSize = 20f
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
    }
    canvas.drawText(CineScoring.format(payload.score), scoreRect.centerX(), scoreRect.top + 80f, scoreNumPaint)
    canvas.drawText("OUT OF 5", scoreRect.centerX(), scoreRect.top + 114f, scoreSubPaint)

    // Verdict Message (2 lines wrapped)
    val msgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = android.graphics.Color.WHITE
        textSize = 34f
        typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
    }
    val words = payload.verdict.message.split(" ")
    val line1 = StringBuilder()
    val line2 = StringBuilder()
    for (word in words) {
        if (line1.length + word.length < 28) {
            if (line1.isNotEmpty()) line1.append(" ")
            line1.append(word)
        } else {
            if (line2.isNotEmpty()) line2.append(" ")
            line2.append(word)
        }
    }
    canvas.drawText(line1.toString(), 325f, boxTop + 135f, msgPaint)
    if (line2.isNotEmpty()) {
        canvas.drawText(line2.toString(), 325f, boxTop + 182f, msgPaint)
    }

    if (hasSecondaryStrip) {
        val stripParts = buildList {
            payload.criticScore?.let { add("★ Critics ${CineScoring.format(it)}/5") }
            payload.roomScore?.let { add("The Room ${CineScoring.format(it)}/5") }
        }.joinToString("   •   ")
        val stripPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = 0xFFC084FC.toInt()
            textSize = 26f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        canvas.drawText(stripParts, 120f, boxTop + 286f, stripPaint)
    }

    // Footer URL
    val footerPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = accentInt
        textSize = 32f
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
    }
    canvas.drawText("thecinemontage.com", w / 2f, h - 68f, footerPaint)

    val dir = File(context.cacheDir, "verdict_cards").apply { mkdirs() }
    val outFile = File(dir, "cinemontage-${payload.slug}-${format.name.lowercase()}.png")
    FileOutputStream(outFile).use { fos ->
        bitmap.compress(Bitmap.CompressFormat.PNG, 96, fos)
    }
    outFile
}
