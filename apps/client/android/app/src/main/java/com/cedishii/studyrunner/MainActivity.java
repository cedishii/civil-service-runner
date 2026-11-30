package com.cedishii.studyrunner;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    // a game: let the menu music start on launch instead of waiting for the first tap
    if (this.bridge != null && this.bridge.getWebView() != null) {
      this.bridge.getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);
    }
  }
}
