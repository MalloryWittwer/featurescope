import "./imagesizeslider.css";

const ImageSizeSlider = ({ imageSize, setImageSize }) => (
  <div className="range-container">
    <label htmlFor="image-size">Image size</label>
    <input
      id="image-size"
      type="range"
      min={8}
      max={64}
      value={imageSize}
      onChange={(e) => setImageSize(Number(e.target.value))}
    />
  </div>
);

export default ImageSizeSlider;
