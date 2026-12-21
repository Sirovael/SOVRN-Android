package dev.sirovael.sovrn

import org.schabi.newpipe.extractor.downloader.Downloader
import org.schabi.newpipe.extractor.downloader.Request
import org.schabi.newpipe.extractor.downloader.Response
import org.schabi.newpipe.extractor.exceptions.ReCaptchaException
import java.net.HttpURLConnection
import java.net.URL

/** HTTP client NewPipeExtractor uses to talk to YouTube. */
object NpDownloader : Downloader() {
    private const val UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0"

    override fun execute(request: Request): Response {
        val c = URL(request.url()).openConnection() as HttpURLConnection
        c.connectTimeout = 15000
        c.readTimeout = 20000
        c.requestMethod = request.httpMethod()
        c.setRequestProperty("User-Agent", UA)
        for ((k, vs) in request.headers()) {
            c.setRequestProperty(k, null)
            for (v in vs) c.addRequestProperty(k, v)
        }
        request.dataToSend()?.let { d ->
            c.doOutput = true
            c.outputStream.use { it.write(d) }
        }
        val code = c.responseCode
        if (code == 429) throw ReCaptchaException("reCaptcha Challenge requested", request.url())
        val body = (if (code >= 400) c.errorStream else c.inputStream)?.use { it.readBytes().toString(Charsets.UTF_8) } ?: ""
        val headers = c.headerFields.filterKeys { it != null }
        return Response(code, c.responseMessage ?: "", headers, body, c.url.toString())
    }
}
