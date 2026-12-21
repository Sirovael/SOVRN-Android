package dev.sirovael.sovrn

import org.json.JSONArray
import org.json.JSONObject
import org.schabi.newpipe.extractor.ServiceList
import org.schabi.newpipe.extractor.search.SearchInfo
import org.schabi.newpipe.extractor.stream.StreamInfoItem

/** SoundCloud search through NewPipeExtractor, in the same shape as the desktop results. */
object SC {
    fun search(q: String): String {
        Resolver.ready()
        val sc = ServiceList.SoundCloud
        val res = SearchInfo.getInfo(sc, sc.searchQHFactory.fromQuery(q, listOf("tracks"), ""))
        val out = JSONArray()
        for (t in res.relatedItems.filterIsInstance<StreamInfoItem>().take(15)) {
            val thumb = t.thumbnails.maxByOrNull { it.height }?.url ?: ""
            out.put(JSONObject().put("title", t.name).put("artist", t.uploaderName ?: "")
                .put("url", t.url).put("source", "SoundCloud").put("duration", t.duration)
                .put("thumb", thumb.replace(Regex("-(mini|tiny|small|badge|t67x67|large|t300x300)\\."), "-t500x500.")))
        }
        return out.toString()
    }
}
