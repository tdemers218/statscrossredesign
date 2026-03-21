// /api/getInjectID.js
export default async function handler(req, res) {
  const { id } = req.query;

  if (!id) {
    return res.status(400).json({
      success: false,
      message: "Missing 'id' parameter",
      extractedID: null
    });
  }

  try {
    const response = await fetch(`https://inject.joshuariley.co.uk/id/${encodeURIComponent(id)}`);

    if (!response.ok) {
      return res.status(500).json({
        success: false,
        message: `Upstream fetch failed with status ${response.status}`,
        extractedID: null
      });
    }

    const data = await response.json(); // ✅ parse JSON, not text

    if (!data || !data.extractedID) {
      return res.status(404).json({
        success: false,
        message: "No extractedID found",
        extractedID: null
      });
    }

    // Return only extractedID (you can keep success/message for compatibility)
    return res.status(200).json({
      success: true,
      message: "ID resolved successfully",
      inputID: id,
      extractedID: data.extractedID // ✅ now just the number
    });

  } catch (err) {
    console.error("[API] Error:", err);
    return res.status(500).json({
      success: false,
      message: "Server error resolving ID",
      extractedID: null
    });
  }
}
