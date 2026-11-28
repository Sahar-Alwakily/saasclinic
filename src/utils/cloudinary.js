export const uploadImageToCloudinary = async (file) => {
  if (!file) return null;

  const cloudName = String(import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
  const uploadPreset = String(import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || '').trim();

  if (!cloudName || !uploadPreset) {
    throw new Error('Cloudinary is not configured: set VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET');
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', uploadPreset);

  try {
    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
      { method: 'POST', body: formData },
    );

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(
        `Cloudinary error: ${errorData.error?.message || 'Unknown error'}`,
      );
    }

    const data = await response.json();
    if (!data.secure_url) throw new Error('Cloudinary did not return secure_url');
    return data.secure_url;
  } catch (error) {
    console.error('Error uploading image:', error);
    throw new Error(`Failed to upload image: ${error.message}`);
  }
};
